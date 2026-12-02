package expo.modules.polypocketnative

import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Native helpers for PolyPocket. See docs/SPEC.md §7.1. */
class PolyPocketNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PolyPocketNative")

    // Android excludes app data from backups via android:allowBackup="false"; nothing to do.
    Function("excludeFromBackup") { _: String -> false }

    // PBKDF2-HMAC-SHA256 over raw bytes (RFC 8018). Implemented directly on Mac so the
    // passphrase bytes are exactly what JS sent, with no provider-specific char encoding.
    AsyncFunction("pbkdf2Sha256") { passwordB64: String, saltB64: String, iterations: Int, keyLength: Int ->
      val password = Base64.decode(passwordB64, Base64.NO_WRAP)
      val salt = Base64.decode(saltB64, Base64.NO_WRAP)
      Base64.encodeToString(pbkdf2(password, salt, iterations, keyLength), Base64.NO_WRAP)
    }
  }

  private fun pbkdf2(password: ByteArray, salt: ByteArray, iterations: Int, keyLength: Int): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    // An empty key is invalid for SecretKeySpec; HMAC treats an empty key as one zero byte block.
    mac.init(SecretKeySpec(if (password.isEmpty()) ByteArray(1) else password, "HmacSHA256"))
    val hLen = mac.macLength
    val blocks = (keyLength + hLen - 1) / hLen
    val out = ByteArray(keyLength)
    for (block in 1..blocks) {
      mac.update(salt)
      mac.update(byteArrayOf((block ushr 24).toByte(), (block ushr 16).toByte(), (block ushr 8).toByte(), block.toByte()))
      var u = mac.doFinal()
      val t = u.copyOf()
      for (i in 1 until iterations) {
        u = mac.doFinal(u)
        for (j in t.indices) t[j] = (t[j].toInt() xor u[j].toInt()).toByte()
      }
      val offset = (block - 1) * hLen
      System.arraycopy(t, 0, out, offset, minOf(hLen, keyLength - offset))
    }
    return out
  }
}
