from fastapi.testclient import TestClient

from nanoscope_agent.main import create_app


def test_health_ok():
    client = TestClient(create_app())
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True, "app_mode": False}


def test_device_open_simulator():
    client = TestClient(create_app())
    response = client.post("/device/open", json={"backend": "simulator"})
    assert response.status_code == 200
    body = response.json()
    assert body["backend"] == "simulator"
    assert "id" in body
    assert "name" in body

    status = client.get("/device")
    assert status.status_code == 200
    assert status.json()["connected"] is True


def test_capture_start_stop_status():
    client = TestClient(create_app())
    client.post("/device/open", json={"backend": "simulator"})
    payload = {
        "channels": [
            {
                "id": "A",
                "kind": "analog",
                "enabled": True,
                "range_v": 5.0,
                "offset_v": 0.0,
                "scale": 1.0,
                "attenuation": 1.0,
            }
        ],
        "sample_rate_hz": 0,
        "capture_size": 64,
        "trigger": None,
    }
    start = client.post("/capture/start", json=payload)
    assert start.status_code == 200
    body = start.json()
    assert body["applied"]["sample_rate_hz"] >= 1.0
    assert body["warnings"]
    assert body["state"] == "running"
    status = client.get("/capture/status")
    assert status.json()["state"] == "running"
    assert status.json()["mode"] == "frame"
    stop = client.post("/capture/stop")
    assert stop.status_code == 200
    assert stop.json()["state"] == "idle"


def test_device_close_releases_backend():
    client = TestClient(create_app())
    assert client.post("/device/open", json={"backend": "simulator"}).status_code == 200
    assert client.get("/device").json()["connected"] is True
    closed = client.post("/device/close")
    assert closed.status_code == 200
    assert closed.json()["connected"] is False
    assert client.get("/device").json()["connected"] is False
