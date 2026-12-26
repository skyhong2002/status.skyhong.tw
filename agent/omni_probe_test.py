import io
import struct
import unittest
from unittest.mock import Mock

from omni_probe import MAGIC, challenge, routes


class TurnCheck(unittest.TestCase):
    tx = b"test-packet!"
    attrs = (struct.pack("!HHI", 9, 4, 0x401)
             + struct.pack("!HH4s", 0x14, 4, b"site")
             + struct.pack("!HH4s", 0x15, 3, b"abc"))

    def reply(self, attrs=attrs, tx=tx, kind=0x113):
        payload = io.BytesIO(struct.pack("!HHI12s", kind, len(attrs), MAGIC, tx) + attrs)
        stream = Mock()
        stream.recv.side_effect = lambda size: payload.read(min(size, 3))
        result = challenge(stream, self.tx)
        self.assertEqual(stream.sendall.call_args.args[0],
                         struct.pack("!HHI12sHHI", 3, 8, MAGIC, self.tx, 25, 4, 17 << 24))
        return result

    def test_fragmented_challenge(self):
        self.assertTrue(self.reply())

    def test_reject_mismatch_success_and_invalid_attributes(self):
        self.assertFalse(self.reply(tx=b"different-id"))
        self.assertFalse(self.reply(kind=0x103))
        self.assertFalse(self.reply(attrs=self.attrs[:-8]))
        self.assertFalse(self.reply(attrs=self.attrs[8:]))
        self.assertFalse(self.reply(attrs=self.attrs[:8] + self.attrs[-8:]))
        self.assertFalse(self.reply(attrs=self.attrs + b"\0\x09\xff\xff"))

    def test_only_turn_uses_public_resolution(self):
        self.assertEqual([key for key, _, _, path in routes() if path is None], ["turn"])
        self.assertEqual(len({key for key, *_ in routes()}), 12)
