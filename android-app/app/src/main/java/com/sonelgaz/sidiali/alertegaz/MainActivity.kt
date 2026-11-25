package com.sonelgaz.sidiali.alertegaz

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.telephony.SmsManager
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText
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

class MainActivity : AppCompatActivity() {

    companion object {
        private const val ADMIN_PHONE = "0661970668"
        private const val EMERGENCY_CALL = "3303"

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
    private lateinit var etInvoiceRef: TextInputEditText
    private lateinit var etNotes: TextInputEditText
    private lateinit var tvGpsStatus: TextView
    private lateinit var rgMotifs: RadioGroup
    private lateinit var btnScanQr: MaterialButton
    private lateinit var btnGps: MaterialButton
    private lateinit var btnSendAlert: MaterialButton
    private lateinit var btnCall3303: MaterialButton

    private var currentLat: Double? = null
    private var currentLng: Double? = null
    private var currentAcc: Float? = null

    private val scanLauncher = registerForActivityResult(ScanContract()) { result ->
        val raw = result.contents
        if (!raw.isNullOrBlank()) {
            val extracted = extractRefOnly(raw)
            etInvoiceRef.setText(extracted)
            Toast.makeText(this, "Référence extraite : $extracted", Toast.LENGTH_SHORT).show()
        }
    }

    private val cameraPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            launchBarcodeScanner()
        } else {
            Toast.makeText(this, "Autorisez la caméra pour scanner la facture.", Toast.LENGTH_LONG).show()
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
            tvGpsStatus.text = "GPS refusé : la position à Sidi Ali est obligatoire."
        }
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

        etInvoiceRef = findViewById(R.id.etInvoiceRef)
        etNotes = findViewById(R.id.etNotes)
        tvGpsStatus = findViewById(R.id.tvGpsStatus)
        rgMotifs = findViewById(R.id.rgMotifs)
        btnScanQr = findViewById(R.id.btnScanQr)
        btnGps = findViewById(R.id.btnGps)
        btnSendAlert = findViewById(R.id.btnSendAlert)
        btnCall3303 = findViewById(R.id.btnCall3303)

        btnCall3303.setOnClickListener {
            startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$EMERGENCY_CALL")))
        }

        btnScanQr.setOnClickListener {
            val camOk = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
            if (camOk) {
                launchBarcodeScanner()
            } else {
                cameraPermLauncher.launch(Manifest.permission.CAMERA)
            }
        }

        btnGps.setOnClickListener {
            fetchGpsLocation()
        }

        btnSendAlert.setOnClickListener {
            val smsOk = ContextCompat.checkSelfPermission(this, Manifest.permission.SEND_SMS) ==
                PackageManager.PERMISSION_GRANTED
            if (smsOk) {
                sendGasLeakAlert()
            } else {
                smsPermLauncher.launch(Manifest.permission.SEND_SMS)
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
            setPrompt("Cadrez le code Data Matrix / QR de votre facture")
            setBeepEnabled(true)
            setOrientationLocked(false)
        }
        scanLauncher.launch(options)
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

        tvGpsStatus.setTextColor(ContextCompat.getColor(this, R.color.navy_primary))
        tvGpsStatus.text = "Recherche GPS en cours à Sidi Ali..."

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
                            tvGpsStatus.setTextColor(ContextCompat.getColor(this, R.color.emergency_red))
                            tvGpsStatus.text = "GPS indisponible. Activez la localisation sur le téléphone puis réessayez."
                        }
                    }
                }
            }
            .addOnFailureListener {
                currentLat = null
                currentLng = null
                tvGpsStatus.setTextColor(ContextCompat.getColor(this, R.color.emergency_red))
                tvGpsStatus.text = "Erreur GPS : activez la localisation à Sidi Ali et réessayez."
            }
    }

    private fun applyLocation(location: Location) {
        if (isInsideSidiAli(location.latitude, location.longitude)) {
            currentLat = location.latitude
            currentLng = location.longitude
            currentAcc = location.accuracy
            tvGpsStatus.setTextColor(ContextCompat.getColor(this, R.color.success_green))
            tvGpsStatus.text = String.format(
                Locale.FRANCE,
                "Position validée : Commune de Sidi Ali (précision %.0f m)",
                location.accuracy
            )
        } else {
            currentLat = null
            currentLng = null
            currentAcc = null
            tvGpsStatus.setTextColor(ContextCompat.getColor(this, R.color.emergency_red))
            tvGpsStatus.text = "Hors commune : service réservé uniquement à la commune de Sidi Ali (Wilaya de Mostaganem)."
        }
    }

    private fun sendGasLeakAlert() {
        val rawRef = etInvoiceRef.text?.toString()?.trim().orEmpty()
        val invoiceRef = extractRefOnly(rawRef)
        if (invoiceRef.isEmpty()) {
            Toast.makeText(this, "Veuillez scanner ou saisir la référence facture.", Toast.LENGTH_LONG).show()
            return
        }

        val lat = currentLat
        val lng = currentLng
        if (lat == null || lng == null || !isInsideSidiAli(lat, lng)) {
            Toast.makeText(
                this,
                "Position GPS requise dans la commune de Sidi Ali (Wilaya de Mostaganem).",
                Toast.LENGTH_LONG
            ).show()
            fetchGpsLocation()
            return
        }

        val selectedId = rgMotifs.checkedRadioButtonId
        val selectedMotif = if (selectedId != -1) {
            findViewById<RadioButton>(selectedId).text.toString()
        } else {
            "Odeur de gaz"
        }

        val dateStr = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRANCE).format(Date())
        val notes = etNotes.text?.toString()?.trim().orEmpty()

        val smsBody = buildString {
            appendLine("ALERTE FUITE GAZ")
            appendLine("Ref: $invoiceRef")
            appendLine("Motif: $selectedMotif")
            appendLine("Date: $dateStr")
            if (notes.isNotEmpty()) appendLine("Note: $notes")
            append(String.format(Locale.US, "Position: https://maps.google.com/?q=%.6f,%.6f", lat, lng))
        }

        syncAlertToServer(invoiceRef, selectedMotif, notes, lat, lng, smsBody)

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
                return
            } catch (_: Exception) {
                // Bascule vers l'application SMS si l'envoi silencieux est bloqué par l'appareil
            }
        }

        val intent = Intent(Intent.ACTION_SENDTO).apply {
            data = Uri.parse("smsto:$ADMIN_PHONE")
            putExtra("sms_body", smsBody)
        }
        startActivity(intent)
    }

    private fun syncAlertToServer(
        invoiceRef: String,
        motif: String,
        notes: String,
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
                    put("motifLabel", motif)
                    put("severity", if (motif.contains("Flamme", ignoreCase = true)) "critique" else "elevee")
                    put("notes", notes)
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
