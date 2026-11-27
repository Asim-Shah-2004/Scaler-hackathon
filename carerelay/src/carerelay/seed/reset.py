def reset_database() -> dict[str, str]:
    return {"status": "reset", "mode": "local_simulation"}


if __name__ == "__main__":
    print(reset_database())
