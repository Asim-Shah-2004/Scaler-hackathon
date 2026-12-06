from app.agent.commands import feature_action


def test_custom_command_targets_only_lunch():
    action = feature_action("Make a lunch with tofu, no peanuts, for tomorrow", "chat", False)
    assert action is not None
    assert action.screen == "nutrition"
    assert action.meal == "lunch"
    assert action.plan_day is not None
    assert "no peanuts" in action.meal_brief


def test_nutrition_accepts_calculable_plant_based_draft(api):
    api.c.groq.replies.append(
        '{"meals":{"lunch":{"title":"Tofu rice bowl","preparation":"Heat the tofu and cooked rice.",'
        '"ingredients":{"tofu":120,"rice":130}}}}'
    )
    data = {"brief": "Make lunch with tofu", "diet": "vegan", "focus": "balanced", "slot": "lunch", "language": "en-IN"}
    result = api.client.post("/v1/nutrition/plan", json=data, headers=api.login())
    assert result.status_code == 200
    assert result.json()["meals"]["lunch"]["ingredients"] == {"tofu": 120, "rice": 130}


def test_nutrition_rejects_wrong_slots_or_food_outside_diet(api):
    api.c.groq.replies.extend(
        [
            '{"meals":{"dinner":{"title":"Rice","preparation":"Cook rice.", "ingredients":{"rice":99}}}}',
            '{"meals":{"lunch":{"title":"Boiled eggs","preparation":"Boil eggs.", "ingredients":{"egg":99}}}}',
        ]
    )
    data = {"brief": "Make lunch", "diet": "vegan", "focus": "balanced", "slot": "lunch", "language": "en-IN"}
    headers = api.login()
    for _ in range(2):
        assert api.client.post("/v1/nutrition/plan", json=data, headers=headers).status_code == 422
