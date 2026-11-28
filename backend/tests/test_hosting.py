from fastapi.testclient import TestClient

from app.main import create_app
from tests import fakes


def build(tmp_path):
    app_dir, site_dir = tmp_path / "app", tmp_path / "site"
    (app_dir / "assets").mkdir(parents=True)
    site_dir.mkdir()
    (app_dir / "index.html").write_text("<title>app</title>")
    (app_dir / "assets" / "a.js").write_text("js")
    (app_dir / "icon.svg").write_text("<svg/>")
    (site_dir / "index.html").write_text("<title>website</title>")
    c = fakes.container()
    c.settings.static_dir, c.settings.site_dir = str(app_dir), str(site_dir)
    return TestClient(create_app(c.settings, c))


def test_website_at_root_and_app_under_app(tmp_path):
    with build(tmp_path) as client:
        assert "website" in client.get("/").text
        assert "app" in client.get("/app/").text
        assert "app" in client.get("/app/visits").text
        assert client.get("/app/assets/a.js").text == "js"
        assert client.get("/app/icon.svg").text == "<svg/>"
        assert client.get("/app", follow_redirects=False).headers["location"] == "/app/"
        assert client.get("/v1/health").json()["status"] == "ok"


def test_root_redirects_to_app_without_website(api):
    response = api.client.get("/", follow_redirects=False)
    assert response.headers["location"] == "/app/"
