from app.agent import actions


def test_parses_valid_actions_and_skips_invalid():
    parsed = actions.parse(
        {
            "actions": [
                {"type": "set_reminder", "title": "Iron tablet", "times": ["21:00"], "days": 30},
                {"type": "unknown"},
                {"type": "log_concern"},
                {"type": "record_barrier", "barrier": "childcare", "note": "kids at home"},
            ]
        }
    )
    assert [type(a).__name__ for a in parsed] == ["SetReminder", "RecordBarrier"]


def test_caps_number_of_actions():
    many = [{"type": "show_info", "title": str(i)} for i in range(10)]
    assert len(actions.parse(many)) == 4
