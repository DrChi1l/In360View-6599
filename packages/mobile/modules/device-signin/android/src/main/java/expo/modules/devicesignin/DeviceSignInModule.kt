package expo.modules.devicesignin

import android.app.KeyguardManager
import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec

// SharedPreferences contains only an Android Keystore AES-GCM encrypted record
// and its expiry. The six-digit code is stored only as a salted PBKDF2 verifier.
// Five consecutive wrong codes destroy quick access, including its keys.
class DeviceSignInModule : Module() {
  private val mutex = Any()
  private val recordAlias = "in360view.quickaccess.record.v2"
  private val bioAlias = "in360view.quickaccess.biometry.v2"
  private var authenticatedBinding: String? = null
  private var biometricCancellation: CancellationSignal? = null
  private val random = SecureRandom()
  private val context get() = requireNotNull(appContext.reactContext)
  private val prefs get() = context.getSharedPreferences("in360view.quickaccess.v2", Context.MODE_PRIVATE)

  private fun keys() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  private fun encode(data: ByteArray) = Base64.encodeToString(data, Base64.NO_WRAP)
  private fun decode(value: String) = Base64.decode(value, Base64.NO_WRAP)
  private fun status(code: String): Map<String, Any> = mapOf("status" to code)
  private fun canEnroll() = Build.VERSION.SDK_INT >= 26 &&
    context.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true

  private fun biometricAvailable(): Boolean {
    if (Build.VERSION.SDK_INT < 30) return false
    return context.getSystemService(BiometricManager::class.java)
      ?.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS
  }

  private fun clearLocked() {
    authenticatedBinding = null
    // Forget the ciphertext before trying to destroy the device-specific keys.
    prefs.edit().clear().commit()
    runCatching { keys().apply { deleteEntry(recordAlias); deleteEntry(bioAlias) } }
    biometricCancellation?.cancel()
    biometricCancellation = null
  }

  private fun hasGrantLocked(): Boolean {
    if (!prefs.contains("record")) return false
    if (!canEnroll()) {
      clearLocked()
      return false
    }
    val until = prefs.getLong("until", 0)
    if (until <= System.currentTimeMillis()) {
      if (until > 0) suspendLocked()
      return false
    }
    return true
  }

  private fun key(alias: String): SecretKey = keys().getKey(alias, null) as SecretKey
  private fun generateRecordKey() {
    val builder = KeyGenParameterSpec.Builder(recordAlias,
      KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
    if (Build.VERSION.SDK_INT >= 35) builder.setUnlockedDeviceRequired(true)
    KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
      .apply { init(builder.build()); generateKey() }
  }

  private fun generateBioKey() {
    if (Build.VERSION.SDK_INT < 30 || !biometricAvailable()) return
    runCatching {
      val spec = KeyGenParameterSpec.Builder(bioAlias, KeyProperties.PURPOSE_ENCRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .setUserAuthenticationRequired(true)
        .setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
        .setInvalidatedByBiometricEnrollment(true)
        .build()
      KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        .apply { init(spec); generateKey() }
    }
  }

  private fun readRecord(): JSONObject {
    val encoded = requireNotNull(prefs.getString("record", null)).split(":", limit = 2)
    check(encoded.size == 2)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key(recordAlias), GCMParameterSpec(128, decode(encoded[0])))
    return JSONObject(String(cipher.doFinal(decode(encoded[1])), Charsets.UTF_8))
  }

  private fun writeRecord(record: JSONObject, until: Long) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key(recordAlias))
    val ciphertext = encode(cipher.iv) + ":" + encode(cipher.doFinal(record.toString().toByteArray(Charsets.UTF_8)))
    check(prefs.edit().putString("record", ciphertext).putLong("until", until).commit())
  }

  private fun verifier(pin: String, salt: ByteArray): ByteArray {
    require(Regex("^[0-9]{6}$").matches(pin))
    val chars = pin.toCharArray()
    val spec = PBEKeySpec(chars, salt, 150_000, 256)
    return try {
      SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    } finally {
      chars.fill('\u0000')
      spec.clearPassword()
    }
  }

  private fun ownerIdentity(grant: String): String =
    JSONObject(grant).getString("userId").also { check(it.isNotEmpty()) }

  private fun suspendLocked() {
    authenticatedBinding = null
    biometricCancellation?.cancel()
    biometricCancellation = null
    if (!prefs.contains("record")) return
    // Invalidate unlock first, even if reading the protected record fails.
    if (!prefs.edit().putLong("until", 0).commit()) {
      clearLocked()
      return
    }
    runCatching {
      val record = readRecord()
      val owner = ownerIdentity(record.getString("grant"))
      record.put("grant", JSONObject().put("userId", owner).put("until", 0).toString())
      writeRecord(record, 0)
    }
  }

  private fun identity(grant: String): Pair<String, Long> {
    val value = JSONObject(grant)
    val owner = value.getString("userId")
    val until = value.getLong("until")
    check(owner.isNotEmpty() && until > System.currentTimeMillis())
    return owner to until
  }

  override fun definition() = ModuleDefinition {
    Name("In360DeviceSignIn")

    AsyncFunction("canEnroll") { canEnroll() }
    AsyncFunction("hasGrant") { synchronized(mutex) { hasGrantLocked() } }
    AsyncFunction("hasEnrollment") { synchronized(mutex) { prefs.contains("record") } }
    AsyncFunction("hasBiometrics") {
      synchronized(mutex) {
        hasGrantLocked() && biometricAvailable() && runCatching { keys().containsAlias(bioAlias) }.getOrDefault(false)
      }
    }
    AsyncFunction("remove") { synchronized(mutex) { clearLocked() } }

    AsyncFunction("suspend") { synchronized(mutex) { suspendLocked() } }

    // Only a full server-verified password sign-in may renew a matching owner.
    AsyncFunction("renewAfterPassword") { grant: String ->
      synchronized(mutex) {
        authenticatedBinding = null
        if (!canEnroll() || !prefs.contains("record") || !keys().containsAlias(recordAlias))
          return@synchronized false
        val record = readRecord()
        val (owner, until) = identity(grant)
        if (ownerIdentity(record.getString("grant")) != owner) return@synchronized false
        record.put("grant", grant).put("failures", 0)
        writeRecord(record, until)
        true
      }
    }

    AsyncFunction("saveWithPIN") { grant: String, pin: String ->
      synchronized(mutex) {
        check(canEnroll())
        val (_, until) = identity(grant)
        val salt = ByteArray(32).also(random::nextBytes)
        val digest = verifier(pin, salt)
        val record = JSONObject().put("grant", grant).put("salt", encode(salt))
          .put("verifier", encode(digest)).put("binding", UUID.randomUUID().toString()).put("failures", 0)
        clearLocked()
        try {
          generateRecordKey()
          writeRecord(record, until)
          generateBioKey()
        } catch (error: Exception) {
          clearLocked()
          throw IllegalStateException("Quick access could not be set up securely.")
        } finally {
          digest.fill(0)
        }
      }
    }

    AsyncFunction("readWithPIN") { pin: String ->
      synchronized(mutex) { readPINLocked(pin) }
    }

    AsyncFunction("readWithBiometrics") { promise: Promise ->
      authenticateBiometrics(promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("rotate") { grant: String ->
      synchronized(mutex) {
        try {
          check(hasGrantLocked())
          val record = readRecord()
          check(authenticatedBinding == record.getString("binding"))
          val old = identity(record.getString("grant"))
          check(old == identity(grant))
          record.put("grant", grant)
          writeRecord(record, old.second)
        } finally { authenticatedBinding = null }
      }
    }

    OnDestroy { synchronized(mutex) { biometricCancellation?.cancel(); biometricCancellation = null; authenticatedBinding = null } }
  }

  private fun readPINLocked(pin: String): Map<String, Any> {
    authenticatedBinding = null
    if (!hasGrantLocked()) return status("expired")
    if (!Regex("^[0-9]{6}$").matches(pin)) return status("invalid")
    return try {
      val record = readRecord()
      val candidate = verifier(pin, decode(record.getString("salt")))
      val matched = try { MessageDigest.isEqual(candidate, decode(record.getString("verifier"))) } finally { candidate.fill(0) }
      if (!matched) {
        val failures = record.getInt("failures") + 1
        if (failures >= 5) {
          clearLocked()
          status("locked")
        } else {
          record.put("failures", failures)
          writeRecord(record, prefs.getLong("until", 0))
          mapOf("status" to "incorrect", "remaining" to (5 - failures))
        }
      } else {
        record.put("failures", 0)
        writeRecord(record, prefs.getLong("until", 0))
        authenticatedBinding = record.getString("binding")
        mapOf("status" to "ok", "grant" to record.getString("grant"))
      }
    } catch (error: Exception) {
      suspendLocked()
      status("expired")
    }
  }

  private fun authenticateBiometrics(promise: Promise) {
    if (Build.VERSION.SDK_INT < 30 || !biometricAvailable()) {
      promise.resolve(status("unavailable")); return
    }
    val activity = appContext.currentActivity ?: run { promise.resolve(status("unavailable")); return }
    val prepared = synchronized(mutex) {
      authenticatedBinding = null
      if (!hasGrantLocked()) null
      else runCatching {
        val record = readRecord()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key(bioAlias))
        record.getString("binding") to cipher
      }.getOrElse {
        runCatching { keys().deleteEntry(bioAlias) }; null
      }
    }
    if (prepared == null) { promise.resolve(status("unavailable")); return }
    val (binding, cipher) = prepared
    val cancellation = CancellationSignal()
    synchronized(mutex) { biometricCancellation?.cancel(); biometricCancellation = cancellation }
    val done = AtomicBoolean(false)
    fun finish(result: Map<String, Any>) {
      if (!done.compareAndSet(false, true)) return
      synchronized(mutex) { if (biometricCancellation === cancellation) biometricCancellation = null }
      promise.resolve(result)
    }
    try {
      val prompt = BiometricPrompt.Builder(activity)
        .setTitle("Unlock In360View")
        .setSubtitle("Use your biometrics or choose your In360View passcode")
        .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        .setNegativeButton("Use passcode", activity.mainExecutor) { _, _ -> finish(status("unavailable")) }
        .build()
      prompt.authenticate(BiometricPrompt.CryptoObject(cipher), cancellation, activity.mainExecutor,
        object : BiometricPrompt.AuthenticationCallback() {
          override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { finish(status("unavailable")) }
          override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
            val unlocked = synchronized(mutex) {
              if (done.get() || biometricCancellation !== cancellation || !hasGrantLocked()) status("expired")
              else try {
                // Prove the OS released the biometric-authentication-bound key.
                requireNotNull(result.cryptoObject?.cipher).doFinal(ByteArray(16).also(random::nextBytes))
                val record = readRecord()
                if (record.getString("binding") != binding) status("expired")
                else {
                  record.put("failures", 0)
                  writeRecord(record, prefs.getLong("until", 0))
                  authenticatedBinding = binding
                  mapOf("status" to "ok", "grant" to record.getString("grant"))
                }
              } catch (error: Exception) { status("unavailable") }
            }
            finish(unlocked)
          }
        })
    } catch (error: Exception) { finish(status("unavailable")) }
  }
}
