from fastapi.testclient import TestClient

from nanoscope_agent.main import create_app


def test_health_ok():
    client = TestClient(create_app())
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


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
