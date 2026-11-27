def propose_action(action_type: str, entity_id: str) -> dict[str, str]:
    return {"action_type": action_type, "entity_id": entity_id, "write_access": "none"}
