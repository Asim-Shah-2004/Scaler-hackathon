from fastapi.testclient import TestClient

from carerelay.api.app import create_app


def test_perf_route_reports_conditions() -> None:
    with TestClient(create_app()) as client:
        response = client.get("/v1/perf/report")
        assert response.status_code == 200
        assert response.json()["mode"] == "local_simulation"
