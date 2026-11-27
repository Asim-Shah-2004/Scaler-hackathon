class EnergyVad:
    def __init__(self, threshold: float = 0.02) -> None:
        self.threshold = threshold

    def is_speech(self, pcm16: bytes) -> bool:
        if not pcm16:
            return False
        samples = [pcm16[index] for index in range(0, len(pcm16), 2) if index + 1 < len(pcm16)]
        if not samples:
            return False
        energy = sum(value * value for value in samples) / len(samples)
        return energy / 65025.0 >= self.threshold
