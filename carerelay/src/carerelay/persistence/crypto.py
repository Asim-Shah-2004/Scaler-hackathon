import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class EnvelopeCrypto:
    def __init__(self, master_key: bytes) -> None:
        if len(master_key) != 32:
            raise ValueError("Master key must be 32 bytes")
        self._kek = AESGCM(master_key)

    def generate_wrapped_dek(self) -> str:
        dek = os.urandom(32)
        nonce = os.urandom(12)
        wrapped = self._kek.encrypt(nonce, dek, None)
        return base64.b64encode(nonce + wrapped).decode("ascii")

    def _unwrap(self, wrapped_b64: str) -> bytes:
        raw = base64.b64decode(wrapped_b64)
        return self._kek.decrypt(raw[:12], raw[12:], None)

    def encrypt_field(self, wrapped_dek: str, plaintext: str) -> str:
        if not plaintext:
            return ""
        dek = self._unwrap(wrapped_dek)
        nonce = os.urandom(12)
        ct = AESGCM(dek).encrypt(nonce, plaintext.encode("utf-8"), None)
        return base64.b64encode(nonce + ct).decode("ascii")

    def decrypt_field(self, wrapped_dek: str, ciphertext_b64: str) -> str:
        if not ciphertext_b64:
            return ""
        dek = self._unwrap(wrapped_dek)
        raw = base64.b64decode(ciphertext_b64)
        pt = AESGCM(dek).decrypt(raw[:12], raw[12:], None)
        return pt.decode("utf-8")
