package com.sonelgaz.sidiali.alertegaz

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.location.Location
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread
import kotlin.math.max
import kotlin.math.roundToInt

class MainActivity : AppCompatActivity() {

    companion object {
        private const val ADMIN_PHONE = "0661970668"
        private const val EMERGENCY_CALL = "3303"
        private const val PREFS_NAME = "alerte_gaz_prefs"
        private const val KEY_INVOICE_REF = "saved_invoice_ref"
        private const val KEY_SENDER_PHONE = "sender_phone"

        private val SIDI_ALI_POLY = arrayOf(
            doubleArrayOf(0.35025, 36.05924),
            doubleArrayOf(0.36729, 36.05293),
            doubleArrayOf(0.38142, 36.05288),
            doubleArrayOf(0.38028, 36.03478),
            doubleArrayOf(0.37414, 36.02664),
            doubleArrayOf(0.39563, 36.01278),
            doubleArrayOf(0.42786, 36.02446),
            doubleArrayOf(0.44984, 36.01461),
            doubleArrayOf(0.45672, 36.00613),
            doubleArrayOf(0.45317, 35.99416),
            doubleArrayOf(0.45713, 35.98762),
            doubleArrayOf(0.45578, 35.97827),
            doubleArrayOf(0.46442, 35.99112),
            doubleArrayOf(0.47086, 35.98109),
            doubleArrayOf(0.47118, 35.98768),
            doubleArrayOf(0.47443, 35.98985),
            doubleArrayOf(0.48164, 35.98338),
            doubleArrayOf(0.49509, 35.98098),
            doubleArrayOf(0.49425, 35.97473),
            doubleArrayOf(0.49702, 35.97255),
            doubleArrayOf(0.51394, 35.98069),
            doubleArrayOf(0.51833, 35.98642),
            doubleArrayOf(0.52195, 35.97857),
            doubleArrayOf(0.51365, 35.97296),
            doubleArrayOf(0.52231, 35.96889),
            doubleArrayOf(0.53642, 35.97863),
            doubleArrayOf(0.53558, 35.98464),
            doubleArrayOf(0.54387, 35.98533),
            doubleArrayOf(0.54843, 35.99255),
            doubleArrayOf(0.55409, 35.98894),
            doubleArrayOf(0.55608, 35.99399),
            doubleArrayOf(0.55274, 36.00281),
            doubleArrayOf(0.5405, 36.01512),
            doubleArrayOf(0.54473, 36.02653),
            doubleArrayOf(0.54687, 36.05998),
            doubleArrayOf(0.55126, 36.06165),
            doubleArrayOf(0.5445, 36.075),
            doubleArrayOf(0.53367, 36.0782),
            doubleArrayOf(0.53156, 36.0959),
            doubleArrayOf(0.52149, 36.09608),
            doubleArrayOf(0.51896, 36.09092),
            doubleArrayOf(0.50362, 36.08938),
            doubleArrayOf(0.48538, 36.09975),
            doubleArrayOf(0.47658, 36.11355),
            doubleArrayOf(0.47801, 36.11774),
            doubleArrayOf(0.47137, 36.11928),
            doubleArrayOf(0.46456, 36.11665),
            doubleArrayOf(0.46144, 36.12112),
            doubleArrayOf(0.44732, 36.11968),
            doubleArrayOf(0.43852, 36.12306),
            doubleArrayOf(0.42634, 36.12175),
            doubleArrayOf(0.42171, 36.12719),
            doubleArrayOf(0.42062, 36.1398),
            doubleArrayOf(0.40588, 36.15211),
            doubleArrayOf(0.39924, 36.1457),
            doubleArrayOf(0.36709, 36.14128),
            doubleArrayOf(0.36486, 36.12576),
            doubleArrayOf(0.37176, 36.11309),
            doubleArrayOf(0.38216, 36.10874),
            doubleArrayOf(0.38458, 36.09287),
            doubleArrayOf(0.37468, 36.08783),
            doubleArrayOf(0.37375, 36.08342),
            doubleArrayOf(0.36864, 36.08388),
            doubleArrayOf(0.36715, 36.07562),
            doubleArrayOf(0.35772, 36.07007),
            doubleArrayOf(0.35025, 36.05924)
        )
    }

    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var mainScroll: ScrollView

    private lateinit var stepViews: List<LinearLayout>
    private lateinit var tvSavedRefS0: TextView
    private lateinit var tvScanCamTitle: TextView
    private lateinit var tvScanError: TextView
    private lateinit var boxRefRead: LinearLayout
    private lateinit var tvRefValue: TextView
    private lateinit var btnRefNext: LinearLayout
    private lateinit var boxManual: LinearLayout
    private lateinit var etManualRef: EditText

    private lateinit var boxGpsStatus: LinearLayout
    private lateinit var dotGps: View
    private lateinit var tvGpsText: TextView
    private lateinit var tvGpsArSub: TextView
    private lateinit var btnGpsRetry: LinearLayout
    private lateinit var btnGpsNext: LinearLayout

    private lateinit var tvRecapMotif: TextView
    private lateinit var tvRecapRef: TextView
    private lateinit var tvRecapPos: TextView
    private lateinit var etSenderPhone: EditText
    private lateinit var btnCopySms: TextView

    private var currentStep = 0
    private var invoiceRef = ""
    private var selectedMotifLabel = ""
    private var selectedMotifSms = ""
    private var selectedSeverity = "elevee"
    private var currentLat: Double? = null
    private var currentLng: Double? = null
    private var currentAcc: Float? = null
    private var lastSmsBody = ""

    private val scanLauncher = registerForActivityResult(ScanContract()) { result ->
        val raw = result.contents
        if (!raw.isNullOrBlank()) {
            applyScannedValue(raw)
        }
    }

    private val pickPhotoLauncher = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            decodeBarcodeFromImageUri(uri)
        }
    }

    private val cameraPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            launchBarcodeScanner()
        } else {
            tvScanError.visibility = View.VISIBLE
            tvScanError.text = "Caméra refusée. Importez une photo ou saisissez la référence manuellement."
            boxManual.visibility = View.VISIBLE
        }
    }

    private val locationPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        val granted = perms[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            perms[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            fetchGpsLocation()
        } else {
            setGpsError(
                "Position GPS obligatoire : activez la localisation sur votre téléphone puis réessayez.",
                "الموقع الجغرافي إجباري: فعّل GPS داخل بلدية سيدي علي."
            )
        }
    }

    private val phoneNumberPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        populateSenderPhoneFromSim()
    }

    private val smsPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        sendGasLeakAlert()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)
        mainScroll = findViewById(R.id.mainScroll)

        stepViews = listOf(
            findViewById(R.id.step0),
            findViewById(R.id.step1),
            findViewById(R.id.step2),
            findViewById(R.id.step3),
            findViewById(R.id.step4),
            findViewById(R.id.step5)
        )

        tvSavedRefS0 = findViewById(R.id.tvSavedRefS0)
        tvScanCamTitle = findViewById(R.id.tvScanCamTitle)
        tvScanError = findViewById(R.id.tvScanError)
        boxRefRead = findViewById(R.id.boxRefRead)
        tvRefValue = findViewById(R.id.tvRefValue)
        btnRefNext = findViewById(R.id.btnRefNext)
        boxManual = findViewById(R.id.boxManual)
        etManualRef = findViewById(R.id.etManualRef)

        boxGpsStatus = findViewById(R.id.boxGpsStatus)
        dotGps = findViewById(R.id.dotGps)
        tvGpsText = findViewById(R.id.tvGpsText)
        tvGpsArSub = findViewById(R.id.tvGpsArSub)
        btnGpsRetry = findViewById(R.id.btnGpsRetry)
        btnGpsNext = findViewById(R.id.btnGpsNext)

        tvRecapMotif = findViewById(R.id.tvRecapMotif)
        tvRecapRef = findViewById(R.id.tvRecapRef)
        tvRecapPos = findViewById(R.id.tvRecapPos)
        etSenderPhone = findViewById(R.id.etSenderPhone)
        btnCopySms = findViewById(R.id.btnCopySms)

        // Charger la référence et le numéro mémorisés
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val storedRef = prefs.getString(KEY_INVOICE_REF, "").orEmpty()
        if (storedRef.isNotEmpty()) {
            invoiceRef = storedRef
            renderStoredRefUi()
        }
        val storedPhone = prefs.getString(KEY_SENDER_PHONE, "").orEmpty()
        if (storedPhone.isNotEmpty()) {
            etSenderPhone.setText(storedPhone)
        }

        requestOrReadSimPhoneNumber()
        wireClicks()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when (currentStep) {
                    1 -> showStep(0)
                    2 -> showStep(1)
                    3 -> showStep(2)
                    4 -> showStep(3)
                    5 -> resetForNewAlert()
                    else -> {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        })

        showStep(0)
    }

    private fun wireClicks() {
        val call3303Listener = View.OnClickListener {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$EMERGENCY_CALL")))
        }
        findViewById<View>(R.id.btnCall3303S0).setOnClickListener(call3303Listener)
        findViewById<View>(R.id.btnCall3303S4).setOnClickListener(call3303Listener)
        findViewById<View>(R.id.btnCall3303S5).setOnClickListener(call3303Listener)

        findViewById<View>(R.id.btnStartAlert).setOnClickListener { showStep(1) }
        findViewById<View>(R.id.btnBackS1).setOnClickListener { showStep(0) }
        findViewById<View>(R.id.btnBackS2).setOnClickListener { showStep(1) }
        findViewById<View>(R.id.btnBackS3).setOnClickListener { showStep(2) }
        findViewById<View>(R.id.btnBackS4).setOnClickListener { showStep(3) }

        findViewById<View>(R.id.btnOpenCam).setOnClickListener {
            tvScanError.visibility = View.GONE
            val camOk = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
            if (camOk) {
                launchBarcodeScanner()
            } else {
                cameraPermLauncher.launch(Manifest.permission.CAMERA)
            }
        }

        findViewById<View>(R.id.btnImportPhoto).setOnClickListener {
            tvScanError.visibility = View.GONE
            pickPhotoLauncher.launch("image/*")
        }

        btnRefNext.setOnClickListener { showStep(2) }

        findViewById<View>(R.id.btnToggleManual).setOnClickListener {
            boxManual.visibility = View.VISIBLE
            etManualRef.setText(invoiceRef)
            etManualRef.requestFocus()
        }

        findViewById<View>(R.id.btnManualConfirm).setOnClickListener {
            val raw = etManualRef.text?.toString()?.trim().orEmpty()
            if (raw.isEmpty()) {
                etManualRef.requestFocus()
                return@setOnClickListener
            }
            applyScannedValue(raw)
        }

        btnGpsRetry.setOnClickListener { fetchGpsLocation() }
        btnGpsNext.setOnClickListener { showStep(3) }

        findViewById<View>(R.id.btnMotif1).setOnClickListener {
            selectMotif("Odeur de gaz", "Odeur de gaz", "elevee")
        }
        findViewById<View>(R.id.btnMotif2).setOnClickListener {
            selectMotif("Compteur endommagé", "Compteur endommage", "elevee")
        }
        findViewById<View>(R.id.btnMotif3).setOnClickListener {
            selectMotif("Fuite avant compteur / Coffret ouvert", "Fuite avant compteur / Coffret ouvert", "critique")
        }
        findViewById<View>(R.id.btnMotif4).setOnClickListener {
            selectMotif("Urgence / Flamme ou étincelle", "URGENCE Flamme / Etincelle", "critique")
        }

        findViewById<View>(R.id.btnSendAlert).setOnClickListener {
            val smsOk = ContextCompat.checkSelfPermission(this, Manifest.permission.SEND_SMS) ==
                PackageManager.PERMISSION_GRANTED
            if (smsOk) {
                sendGasLeakAlert()
            } else {
                smsPermLauncher.launch(Manifest.permission.SEND_SMS)
            }
        }

        findViewById<View>(R.id.btnReopenSms).setOnClickListener {
            if (lastSmsBody.isNotEmpty()) {
                openSmsComposer(lastSmsBody)
            }
        }

        btnCopySms.setOnClickListener {
            if (lastSmsBody.isNotEmpty()) {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Alerte Gaz", lastSmsBody))
                btnCopySms.text = "Copié"
            }
        }

        findViewById<View>(R.id.btnNewAlert).setOnClickListener {
            resetForNewAlert()
        }
    }

    private fun showStep(step: Int) {
        currentStep = step
        stepViews.forEachIndexed { idx, view ->
            view.visibility = if (idx == step) View.VISIBLE else View.GONE
        }
        mainScroll.post { mainScroll.scrollTo(0, 0) }
        if (step == 2) {
            fetchGpsLocation()
        } else if (step == 4) {
            renderRecap()
        }
    }

    private fun resetForNewAlert() {
        // Conserve la référence facture et le numéro en mémoire pour l'alerte suivante
        selectedMotifLabel = ""
        selectedMotifSms = ""
        lastSmsBody = ""
        btnCopySms.text = "Copier"
        renderStoredRefUi()
        showStep(0)
    }

    private fun renderStoredRefUi() {
        if (invoiceRef.isNotEmpty()) {
            tvSavedRefS0.visibility = View.VISIBLE
            tvSavedRefS0.text = "Référence enregistrée : $invoiceRef"
            tvRefValue.text = invoiceRef
            boxRefRead.visibility = View.VISIBLE
            btnRefNext.visibility = View.VISIBLE
            tvScanCamTitle.text = "Scanner à nouveau"
        } else {
            tvSavedRefS0.visibility = View.GONE
            boxRefRead.visibility = View.GONE
            btnRefNext.visibility = View.GONE
            tvScanCamTitle.text = "Ouvrir la caméra"
        }
    }

    private fun applyScannedValue(rawValue: String) {
        val refOnly = extractRefOnly(rawValue)
        if (refOnly.isEmpty()) return

        invoiceRef = refOnly
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_INVOICE_REF, refOnly)
            .apply()

        tvScanError.visibility = View.GONE
        boxManual.visibility = View.GONE
        renderStoredRefUi()
        Toast.makeText(this, "Référence lue : $refOnly", Toast.LENGTH_SHORT).show()
    }

    private fun renderRecap() {
        tvRecapMotif.text = selectedMotifLabel
        tvRecapRef.text = "Référence : ${if (invoiceRef.isNotEmpty()) invoiceRef else "—"}"
        tvRecapPos.text = if (currentLat != null) "Position : envoyée" else "Position : non disponible"
        if (etSenderPhone.text.isNullOrBlank()) {
            populateSenderPhoneFromSim()
        }
    }

    private fun selectMotif(label: String, smsVal: String, severity: String) {
        selectedMotifLabel = label
        selectedMotifSms = smsVal
        selectedSeverity = severity
        showStep(4)
    }

    private fun decodeBarcodeFromImageUri(uri: Uri) {
        thread {
            var decoded: String? = null
            try {
                contentResolver.openInputStream(uri)?.use { stream ->
                    val original = BitmapFactory.decodeStream(stream)
                    if (original != null) {
                        val maxSide = max(original.width, original.height)
                        val scaled = if (maxSide > 1100) {
                            val ratio = 1100f / maxSide.toFloat()
                            Bitmap.createScaledBitmap(
                                original,
                                (original.width * ratio).roundToInt(),
                                (original.height * ratio).roundToInt(),
                                true
                            )
                        } else {
                            original
                        }
                        decoded = decodeBitmapBarcode(scaled)
                        if (decoded == null && scaled.width > 120 && scaled.height > 120) {
                            val cw = (scaled.width * 0.6f).roundToInt()
                            val ch = (scaled.height * 0.6f).roundToInt()
                            val cx = (scaled.width - cw) / 2
                            val cy = (scaled.height - ch) / 2
                            val cropped = Bitmap.createBitmap(scaled, cx, cy, cw, ch)
                            decoded = decodeBitmapBarcode(cropped)
                        }
                    }
                }
            } catch (_: Exception) {
                decoded = null
            }

            runOnUiThread {
                val value = decoded
                if (!value.isNullOrBlank()) {
                    applyScannedValue(value)
                } else {
                    tvScanError.visibility = View.VISIBLE
                    tvScanError.text = "Code Data Matrix / QR non détecté sur cette photo. Rapprochez-vous ou saisissez la référence."
                }
            }
        }
    }

    private fun decodeBitmapBarcode(bitmap: Bitmap): String? {
        val w = bitmap.width
        val h = bitmap.height
        val pixels = IntArray(w * h)
        bitmap.getPixels(pixels, 0, w, 0, 0, w, h)
        val source = RGBLuminanceSource(w, h, pixels)

        val hints = mapOf(
            DecodeHintType.POSSIBLE_FORMATS to listOf(
                BarcodeFormat.DATA_MATRIX,
                BarcodeFormat.QR_CODE,
                BarcodeFormat.CODE_128,
                BarcodeFormat.EAN_13
            ),
            DecodeHintType.TRY_HARDER to true
        )
        val reader = MultiFormatReader().apply { setHints(hints) }

        return try {
            reader.decodeWithState(BinaryBitmap(HybridBinarizer(source))).text
        } catch (_: Exception) {
            reader.reset()
            try {
                reader.decodeWithState(BinaryBitmap(GlobalHistogramBinarizer(source))).text
            } catch (_: Exception) {
                null
            }
        } finally {
            reader.reset()
        }
    }

    private fun hasPhoneNumberPermission(): Boolean {
        val stateOk = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.READ_PHONE_STATE
        ) == PackageManager.PERMISSION_GRANTED
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val numOk = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.READ_PHONE_NUMBERS
            ) == PackageManager.PERMISSION_GRANTED
            return numOk || stateOk
        }
        return stateOk
    }

    private fun requestOrReadSimPhoneNumber() {
        if (hasPhoneNumberPermission()) {
            populateSenderPhoneFromSim()
            return
        }
        val perms = mutableListOf(Manifest.permission.READ_PHONE_STATE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            perms.add(Manifest.permission.READ_PHONE_NUMBERS)
        }
        phoneNumberPermLauncher.launch(perms.toTypedArray())
    }

    @SuppressLint("MissingPermission", "HardwareIds")
    private fun detectSimPhoneNumber(): String {
        if (!hasPhoneNumberPermission()) return ""
        try {
            val subManager = getSystemService(SubscriptionManager::class.java)
            if (subManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val defaultNum = subManager.getPhoneNumber(SubscriptionManager.DEFAULT_SUBSCRIPTION_ID)
                    if (!defaultNum.isNullOrBlank()) return normalizePhone(defaultNum)
                }
                val list = subManager.activeSubscriptionInfoList
                if (!list.isNullOrEmpty()) {
                    for (info in list) {
                        val candidate = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            subManager.getPhoneNumber(info.subscriptionId)
                        } else {
                            @Suppress("DEPRECATION")
                            info.number
                        }
                        if (!candidate.isNullOrBlank()) return normalizePhone(candidate)
                    }
                }
            }
        } catch (_: Exception) {
            // Fallback to TelephonyManager
        }

        return try {
            val tm = getSystemService(TelephonyManager::class.java)
            @Suppress("DEPRECATION")
            val line1 = tm?.line1Number
            if (!line1.isNullOrBlank()) normalizePhone(line1) else ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun normalizePhone(raw: String): String {
        val cleaned = raw.trim().replace(Regex("[^+\\d]"), "")
        return if (cleaned.startsWith("+213") && cleaned.length >= 13) {
            "0" + cleaned.substring(4)
        } else if (cleaned.startsWith("00213") && cleaned.length >= 14) {
            "0" + cleaned.substring(5)
        } else {
            cleaned
        }
    }

    private fun populateSenderPhoneFromSim() {
        val detected = detectSimPhoneNumber()
        if (detected.isNotEmpty()) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_SENDER_PHONE, detected)
                .apply()
            if (etSenderPhone.text.isNullOrBlank()) {
                etSenderPhone.setText(detected)
            }
        }
    }

    private fun extractRefOnly(raw: String): String {
        val m15 = Regex("(?:^|[^\\d])(\\d{15})(?:[^\\d]|$)").find(raw)
        if (m15 != null) return m15.groupValues[1]
        val m279 = Regex("(279\\d{12})").find(raw)
        if (m279 != null) return m279.groupValues[1]
        val m12to18 = Regex("(\\d{12,18})").find(raw)
        if (m12to18 != null) return m12to18.groupValues[1]
        return raw.trim().split(Regex("[|;\\s\\r\\n]+")).firstOrNull()?.take(40) ?: ""
    }

    private fun isInsideSidiAli(lat: Double, lon: Double): Boolean {
        if (lat < 35.96888 || lat > 36.15229 || lon < 0.35025 || lon > 0.55608) return false
        var inside = false
        var j = SIDI_ALI_POLY.size - 1
        for (i in SIDI_ALI_POLY.indices) {
            val xi = SIDI_ALI_POLY[i][0]
            val yi = SIDI_ALI_POLY[i][1]
            val xj = SIDI_ALI_POLY[j][0]
            val yj = SIDI_ALI_POLY[j][1]
            if ((yi > lat) != (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) {
                inside = !inside
            }
            j = i
        }
        return inside
    }

    private fun launchBarcodeScanner() {
        val options = ScanOptions().apply {
            setDesiredBarcodeFormats(
                ScanOptions.DATA_MATRIX,
                ScanOptions.QR_CODE,
                ScanOptions.CODE_128
            )
            setPrompt("Cadrez le carré Data Matrix / QR au centre")
            setBeepEnabled(true)
            setOrientationLocked(false)
        }
        scanLauncher.launch(options)
    }

    private fun setGpsSearching() {
        boxGpsStatus.setBackgroundResource(R.drawable.bg_card_white)
        dotGps.setBackgroundResource(R.drawable.dot_slate)
        tvGpsText.text = "Vérification de votre position dans la commune de Sidi Ali…"
        tvGpsArSub.visibility = View.GONE
        btnGpsNext.visibility = View.GONE
        btnGpsRetry.visibility = View.VISIBLE
    }

    private fun setGpsOk(accMeters: Int) {
        boxGpsStatus.setBackgroundResource(R.drawable.bg_card_green)
        dotGps.setBackgroundResource(R.drawable.dot_green)
        tvGpsText.text = "Position validée : Commune de Sidi Ali (précision $accMeters m)"
        tvGpsArSub.visibility = View.GONE
        btnGpsRetry.visibility = View.GONE
        btnGpsNext.visibility = View.VISIBLE
    }

    private fun setGpsError(frMsg: String, arMsg: String) {
        boxGpsStatus.setBackgroundResource(R.drawable.bg_card_red)
        dotGps.setBackgroundResource(R.drawable.dot_red)
        tvGpsText.text = frMsg
        tvGpsArSub.text = arMsg
        tvGpsArSub.visibility = View.VISIBLE
        btnGpsNext.visibility = View.GONE
        btnGpsRetry.visibility = View.VISIBLE
    }

    @SuppressLint("MissingPermission")
    private fun fetchGpsLocation() {
        val fineGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (!fineGranted && !coarseGranted) {
            locationPermLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
            return
        }

        setGpsSearching()

        val cts = CancellationTokenSource()
        fusedLocationClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cts.token)
            .addOnSuccessListener { location ->
                if (location != null) {
                    applyLocation(location)
                } else {
                    fusedLocationClient.lastLocation.addOnSuccessListener { lastLoc ->
                        if (lastLoc != null) {
                            applyLocation(lastLoc)
                        } else {
                            currentLat = null
                            currentLng = null
                            setGpsError(
                                "Position GPS obligatoire : activez la localisation sur votre téléphone puis réessayez.",
                                "الموقع الجغرافي إجباري: فعّل GPS داخل بلدية سيدي علي."
                            )
                        }
                    }
                }
            }
            .addOnFailureListener {
                currentLat = null
                currentLng = null
                setGpsError(
                    "Position GPS obligatoire : activez la localisation sur votre téléphone puis réessayez.",
                    "الموقع الجغرافي إجباري: فعّل GPS داخل بلدية سيدي علي."
                )
            }
    }

    private fun applyLocation(location: Location) {
        if (isInsideSidiAli(location.latitude, location.longitude)) {
            currentLat = location.latitude
            currentLng = location.longitude
            currentAcc = location.accuracy
            setGpsOk(location.accuracy.roundToInt())
        } else {
            currentLat = null
            currentLng = null
            currentAcc = null
            setGpsError(
                "Hors commune : votre position est en dehors de la commune de Sidi Ali (Wilaya de Mostaganem). Ce service ne fonctionne pas hors commune.",
                "خارج النطاق: هذه الخدمة تعمل داخل بلدية سيدي علي (ولاية مستغانم) فقط."
            )
        }
    }

    private fun sendGasLeakAlert() {
        if (invoiceRef.isEmpty()) {
            showStep(1)
            return
        }

        val lat = currentLat
        val lng = currentLng
        if (lat == null || lng == null || !isInsideSidiAli(lat, lng)) {
            showStep(2)
            return
        }

        val manualOrDetected = etSenderPhone.text?.toString()?.trim().orEmpty()
        val senderPhone = if (manualOrDetected.isNotEmpty()) {
            normalizePhone(manualOrDetected)
        } else {
            detectSimPhoneNumber()
        }
        if (senderPhone.isNotEmpty()) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_SENDER_PHONE, senderPhone)
                .apply()
            if (etSenderPhone.text.isNullOrBlank()) {
                etSenderPhone.setText(senderPhone)
            }
        }

        val dateStr = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRANCE).format(Date())
        val motifSms = selectedMotifSms.ifEmpty { "Odeur de gaz" }

        val smsBody = buildString {
            appendLine("ALERTE FUITE GAZ")
            appendLine("Ref: $invoiceRef")
            appendLine("Motif: $motifSms")
            if (senderPhone.isNotEmpty()) appendLine("Tel: $senderPhone")
            appendLine("Date: $dateStr")
            append(String.format(Locale.US, "Position: https://maps.google.com/?q=%.6f,%.6f", lat, lng))
        }
        lastSmsBody = smsBody

        syncAlertToServer(invoiceRef, senderPhone, selectedMotifLabel.ifEmpty { motifSms }, lat, lng, smsBody)

        val smsGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED

        if (smsGranted) {
            try {
                val smsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    getSystemService(SmsManager::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    SmsManager.getDefault()
                }
                val parts = smsManager.divideMessage(smsBody)
                smsManager.sendMultipartTextMessage(ADMIN_PHONE, null, parts, null, null)
                Toast.makeText(this, "Alerte SMS envoyée avec succès.", Toast.LENGTH_LONG).show()
                showStep(5)
                return
            } catch (_: Exception) {
                // Bascule vers l'application SMS si l'envoi silencieux est bloqué par l'appareil
            }
        }

        openSmsComposer(smsBody)
        showStep(5)
    }

    private fun openSmsComposer(body: String) {
        val intent = Intent(Intent.ACTION_SENDTO).apply {
            data = Uri.parse("smsto:$ADMIN_PHONE")
            putExtra("sms_body", body)
        }
        startActivity(intent)
    }

    private fun syncAlertToServer(
        invoiceRef: String,
        senderPhone: String,
        motifLabel: String,
        lat: Double,
        lng: Double,
        smsBody: String
    ) {
        thread {
            try {
                val url = URL(BuildConfig.SERVER_URL)
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 5000
                    readTimeout = 5000
                    setRequestProperty("Content-Type", "application/json")
                    doOutput = true
                }
                val payload = JSONObject().apply {
                    put("invoiceRef", invoiceRef)
                    put("subscriberPhone", senderPhone)
                    put("motifLabel", motifLabel)
                    put("severity", selectedSeverity)
                    put("notes", "")
                    put("latitude", lat)
                    put("longitude", lng)
                    put("accuracy", currentAcc)
                    put("smsTarget", "Astreinte SMS")
                    put("smsBody", smsBody)
                    put("source", "android-native")
                }
                OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }
                conn.responseCode
                conn.disconnect()
            } catch (_: Exception) {
                // L'envoi SMS direct reste prioritaire même hors ligne
            }
        }
    }
}
