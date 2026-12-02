import CommonCrypto
import ExpoModulesCore
import Foundation

/// Native helpers that would be too slow or impossible in JS. See docs/SPEC.md §3.3 and §7.1.
public class PolyPocketNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PolyPocketNative")

    /// Sets `isExcludedFromBackupKey` on a file or directory so iOS device backups skip it.
    Function("excludeFromBackup") { (uri: String) -> Bool in
      guard var url = URL(string: uri), url.isFileURL else {
        return false
      }
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      do {
        try url.setResourceValues(values)
        return true
      } catch {
        return false
      }
    }

    /// PBKDF2-HMAC-SHA256 over raw bytes. Inputs and output are base64 so there's no
    /// ambiguity about string encodings; the JS side UTF-8 encodes the passphrase.
    AsyncFunction("pbkdf2Sha256") { (passwordB64: String, saltB64: String, iterations: Int, keyLength: Int) throws -> String in
      guard let password = Data(base64Encoded: passwordB64), let salt = Data(base64Encoded: saltB64) else {
        throw Exception(name: "ERR_PBKDF2_INPUT", description: "Invalid base64 input")
      }
      var derived = Data(count: keyLength)
      let status = derived.withUnsafeMutableBytes { derivedPtr in
        password.withUnsafeBytes { passwordPtr in
          salt.withUnsafeBytes { saltPtr in
            CCKeyDerivationPBKDF(
              CCPBKDFAlgorithm(kCCPBKDF2),
              passwordPtr.baseAddress?.assumingMemoryBound(to: Int8.self),
              password.count,
              saltPtr.baseAddress?.assumingMemoryBound(to: UInt8.self),
              salt.count,
              CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
              UInt32(iterations),
              derivedPtr.baseAddress?.assumingMemoryBound(to: UInt8.self),
              keyLength
            )
          }
        }
      }
      guard status == kCCSuccess else {
        throw Exception(name: "ERR_PBKDF2", description: "PBKDF2 failed with status \(status)")
      }
      return derived.base64EncodedString()
    }
  }
}
