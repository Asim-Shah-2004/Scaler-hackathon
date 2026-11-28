import httpx

from app.api import routes_app


def test_version_without_static_build_or_manifest(api):
    assert api.client.get("/v1/app/version").json() == {"build": "dev", "apk": {}}


def test_build_id_changes_with_index(tmp_path):
    (tmp_path / "index.html").write_text("<script src=a.js>")
    first = routes_app.web_build(str(tmp_path))
    (tmp_path / "index.html").write_text("<script src=b.js>")
    assert routes_app.web_build(str(tmp_path)) != first


async def test_manifest_is_fetched_and_cached(mock_http, monkeypatch):
    monkeypatch.setattr(routes_app, "_manifest_expiry", 0.0)
    seen = mock_http(lambda request: httpx.Response(200, json={"version": "1.1.0", "url": "https://x/app.apk"}))
    assert (await routes_app.apk_manifest("https://x/latest.json"))["version"] == "1.1.0"
    await routes_app.apk_manifest("https://x/latest.json")
    assert len(seen) == 1
