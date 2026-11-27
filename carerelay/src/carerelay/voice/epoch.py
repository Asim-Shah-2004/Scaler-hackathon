class EpochController:
    def __init__(self) -> None:
        self.epoch = 0

    def interrupt(self) -> int:
        self.epoch += 1
        return self.epoch

    def current(self) -> int:
        return self.epoch
