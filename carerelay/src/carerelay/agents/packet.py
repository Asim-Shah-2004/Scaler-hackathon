def clinician_packet(patient_words: str, barriers: str, case_history: str) -> dict[str, str]:
    return {
        "patient_words": patient_words,
        "barriers": barriers,
        "case_history": case_history,
        "recommendation": "review_only",
    }
