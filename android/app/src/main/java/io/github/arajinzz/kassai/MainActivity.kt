package io.github.arajinzz.kassai

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Hosts kassai-offline.html in a WebView and gives it a WebHID-like API (see assets/hid-bridge.js)
 * backed by Android's USB host API, because Chrome on Android has no WebHID.
 */
class MainActivity : ComponentActivity() {

    companion object {
        private const val TAG = "KassaiUsb"
        private const val VID = 0x3783
        private const val ACTION_PERMISSION = "io.github.arajinzz.kassai.USB_PERMISSION"
        private const val PAGE = "https://appassets.androidplatform.net/assets/kassai-offline.html"
    }

    private class Conn(
        val device: UsbDevice,
        val connection: UsbDeviceConnection,
        val iface: UsbInterface,
        val epIn: UsbEndpoint,
        val epOut: UsbEndpoint?,
    ) {
        @Volatile var running = true
        var reader: Thread? = null
    }

    private lateinit var web: WebView
    private lateinit var usb: UsbManager
    private val conns = ConcurrentHashMap<String, Conn>()
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val openDocument = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        fileCallback?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        fileCallback = null
    }

    private val usbReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val dev = intent.usbDevice()
            when (intent.action) {
                ACTION_PERMISSION -> {
                    val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
                    js("__kassaiUsb.onPermission(${JSONObject.quote(dev?.deviceName ?: "")}, $granted)")
                }
                UsbManager.ACTION_USB_DEVICE_DETACHED -> dev?.let {
                    closeConn(it.deviceName)
                    js("__kassaiUsb.onDetach(${JSONObject.quote(it.deviceName)})")
                }
                UsbManager.ACTION_USB_DEVICE_ATTACHED -> dev?.let {
                    if (it.vendorId == VID) js("__kassaiUsb.onAttach()")
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        usb = getSystemService(Context.USB_SERVICE) as UsbManager
        WebView.setWebContentsDebuggingEnabled(true)   // allows chrome://inspect from a PC for troubleshooting

        val root = FrameLayout(this)
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true          // profiles are kept in localStorage
            useWideViewPort = true            // desktop-style layout, zoomed to fit
            loadWithOverviewMode = true
            builtInZoomControls = true
            displayZoomControls = false
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                openDocument.launch(arrayOf("application/json", "text/plain", "application/octet-stream", "*/*"))
                return true
            }
        }
        web.addJavascriptInterface(Bridge(), "KassaiUsb")

        ContextCompat.registerReceiver(
            this, usbReceiver,
            IntentFilter().apply {
                addAction(ACTION_PERMISSION)
                addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
                addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            },
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(PAGE)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Launched again by plugging the controller in while the app is open.
        if (intent.action == UsbManager.ACTION_USB_DEVICE_ATTACHED) js("__kassaiUsb.onAttach()")
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        for (id in conns.keys.toList()) closeConn(id)
        try { unregisterReceiver(usbReceiver) } catch (_: Exception) {}
        web.destroy()
        super.onDestroy()
    }

    private fun js(code: String) {
        web.post { web.evaluateJavascript(code, null) }
    }

    private fun findDevice(id: String): UsbDevice? = usb.deviceList[id]

    private fun closeConn(id: String) {
        val c = conns.remove(id) ?: return
        c.running = false
        try { c.reader?.join(500) } catch (_: InterruptedException) {}
        try { c.connection.releaseInterface(c.iface) } catch (_: Exception) {}
        try { c.connection.close() } catch (_: Exception) {}
    }

    /**
     * The configuration interface is the vendor HID interface (usage page 0xFF00) with interrupt IN and OUT
     * endpoints (interface 2 on the Kassai). Pick it without touching the keyboard/mouse interfaces.
     */
    private fun pickConfigInterface(dev: UsbDevice): UsbInterface? {
        val hid = (0 until dev.interfaceCount).map { dev.getInterface(it) }.filter { it.interfaceClass == UsbConstants.USB_CLASS_HID }
        fun hasOut(i: UsbInterface) = (0 until i.endpointCount).any { i.getEndpoint(it).direction == UsbConstants.USB_DIR_OUT }
        return hid.firstOrNull { it.interfaceSubclass == 0 && hasOut(it) }
            ?: hid.firstOrNull { it.id == 2 }
            ?: hid.lastOrNull()
    }

    private fun safeProductName(d: UsbDevice): String =
        try { d.productName ?: "Kassai" } catch (_: SecurityException) { "Kassai" }

    inner class Bridge {

        @JavascriptInterface
        fun list(): String {
            val arr = JSONArray()
            for (d in usb.deviceList.values) {
                if (d.vendorId != VID) continue
                arr.put(JSONObject().apply {
                    put("id", d.deviceName)
                    put("vendorId", d.vendorId)
                    put("productId", d.productId)
                    put("productName", safeProductName(d))
                    put("permitted", usb.hasPermission(d))
                    put("usagePages", JSONArray().put(0xFF00))
                })
            }
            return arr.toString()
        }

        @JavascriptInterface
        fun requestPermission(id: String) {
            val d = findDevice(id)
            if (d == null) { js("__kassaiUsb.onPermission(${JSONObject.quote(id)}, false)"); return }
            if (usb.hasPermission(d)) { js("__kassaiUsb.onPermission(${JSONObject.quote(id)}, true)"); return }
            val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            val pi = PendingIntent.getBroadcast(this@MainActivity, 0, Intent(ACTION_PERMISSION).setPackage(packageName), flags)
            usb.requestPermission(d, pi)
        }

        /** Returns "" on success, otherwise an error message. */
        @JavascriptInterface
        fun open(id: String): String {
            if (conns.containsKey(id)) return ""
            return try {
                val d = findDevice(id) ?: return "controller not found"
                if (!usb.hasPermission(d)) return "no USB permission"
                val iface = pickConfigInterface(d) ?: return "configuration interface not found"
                val connection = usb.openDevice(d) ?: return "could not open the controller"
                if (!connection.claimInterface(iface, true)) { connection.close(); return "could not claim interface ${iface.id}" }
                var epIn: UsbEndpoint? = null
                var epOut: UsbEndpoint? = null
                for (i in 0 until iface.endpointCount) {
                    val ep = iface.getEndpoint(i)
                    if (ep.direction == UsbConstants.USB_DIR_IN) epIn = epIn ?: ep else epOut = epOut ?: ep
                }
                val inEp = epIn ?: run { connection.releaseInterface(iface); connection.close(); return "no IN endpoint" }
                val c = Conn(d, connection, iface, inEp, epOut)
                c.reader = Thread({
                    val buf = ByteArray(maxOf(64, inEp.maxPacketSize))
                    while (c.running) {
                        val n = connection.bulkTransfer(inEp, buf, buf.size, 250)
                        if (n > 0) {
                            val s = Base64.encodeToString(buf, 0, n, Base64.NO_WRAP)
                            js("__kassaiUsb.onInput(${JSONObject.quote(id)}, '$s')")
                        }
                    }
                }, "kassai-usb-reader").apply { isDaemon = true; start() }
                conns[id] = c
                Log.i(TAG, "opened $id iface=${iface.id} in=${inEp.address} out=${epOut?.address}")
                ""
            } catch (e: Exception) {
                Log.e(TAG, "open failed", e)
                e.message ?: e.toString()
            }
        }

        @JavascriptInterface
        fun close(id: String) = closeConn(id)

        /** Sends one 64-byte output report. Returns "" on success, otherwise an error message. */
        @JavascriptInterface
        fun send(id: String, reportId: Int, b64: String): String {
            val c = conns[id] ?: return "not open"
            val data = Base64.decode(b64, Base64.DEFAULT)
            val n = if (c.epOut != null) {
                c.connection.bulkTransfer(c.epOut, data, data.size, 1000)
            } else {
                // HID SET_REPORT (output) over the control endpoint
                c.connection.controlTransfer(0x21, 0x09, (0x02 shl 8) or (reportId and 0xFF), c.iface.id, data, data.size, 1000)
            }
            return if (n >= 0) "" else "USB write failed"
        }

        /** Saves an exported file to Downloads/Kassai. Returns the location, or "ERR: …". */
        @JavascriptInterface
        fun saveFile(name: String, text: String): String {
            val safe = name.replace(Regex("[^\\w.\\-]+"), "_").ifBlank { "kassai.json" }
            return try {
                val where = if (Build.VERSION.SDK_INT >= 29) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safe)
                        put(MediaStore.Downloads.MIME_TYPE, "application/json")
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Kassai")
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("could not create file")
                    contentResolver.openOutputStream(uri)?.use { it.write(text.toByteArray()) }
                    "Downloads/Kassai/$safe"
                } else {
                    val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir
                    val f = File(dir, safe)
                    f.writeText(text)
                    f.absolutePath
                }
                runOnUiThread { Toast.makeText(this@MainActivity, "Saved to $where", Toast.LENGTH_LONG).show() }
                where
            } catch (e: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, "Save failed: ${e.message}", Toast.LENGTH_LONG).show() }
                "ERR: ${e.message}"
            }
        }
    }

    private fun Intent.usbDevice(): UsbDevice? =
        if (Build.VERSION.SDK_INT >= 33) getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
        else @Suppress("DEPRECATION") getParcelableExtra(UsbManager.EXTRA_DEVICE)
}
