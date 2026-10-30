using System.Collections;
using System.Text;
using AiPlcStudio;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

/// Integração real: cena Reception + backend FastAPI em http://127.0.0.1:8000 (PLC_MODE=simulation).
/// Inicie o backend antes de rodar. Sem backend, os testes falham de propósito.
public class ReceptionIntegrationTests
{
    PlcApiClient api;
    Turnstile turnstile;
    CharacterController player;

    [UnitySetUp]
    public IEnumerator LoadScene()
    {
        yield return SceneManager.LoadSceneAsync("Reception");
        api = Object.FindFirstObjectByType<PlcApiClient>();
        var url = System.Environment.GetEnvironmentVariable("AIPLC_API_URL"); // backend isolado para testes
        if (!string.IsNullOrEmpty(url)) api.baseUrl = url;
        turnstile = Object.FindFirstObjectByType<Turnstile>();
        player = GameObject.FindWithTag("Player").GetComponent<CharacterController>();
        player.GetComponent<ThirdPersonController>().enabled = false; // o teste move o personagem
        yield return Post("/api/emergency", "{\"active\":false}");
        yield return new WaitForSeconds(6f); // garante que qualquer liberação anterior expirou
        Assert.IsTrue(api.Online, "Backend FastAPI não respondeu em " + api.baseUrl);
    }

    [UnityTest]
    public IEnumerator ShowsSimulationMode()
    {
        Assert.AreEqual("simulation", api.State.mode);
        yield break;
    }

    [UnityTest]
    public IEnumerator BlockedCardIsDeniedAndGateStaysClosed()
    {
        AccessResult result = null;
        api.Swipe("CARD-0002", r => result = r, Assert.Fail);
        yield return new WaitUntil(() => result != null);
        Assert.IsFalse(result.granted);
        Assert.AreEqual("card_not_authorized", result.reason);

        yield return Walk(new Vector3(0, 0, 1), 3f);
        Assert.IsFalse(turnstile.IsOpen);
        Assert.Less(player.transform.position.z, 0f, "personagem atravessou a catraca travada");
    }

    [UnityTest]
    public IEnumerator EmergencyKeepsGateClosed()
    {
        yield return Post("/api/emergency", "{\"active\":true}");
        AccessResult result = null;
        api.Swipe("CARD-0001", r => result = r, Assert.Fail);
        yield return new WaitUntil(() => result != null);
        Assert.IsFalse(result.granted);
        Assert.AreEqual("plc_kept_locked", result.reason);
        yield return new WaitForSeconds(0.5f);
        Assert.IsFalse(turnstile.IsOpen);
        yield return Post("/api/emergency", "{\"active\":false}");
    }

    [UnityTest]
    public IEnumerator AuthorizedCardOpensGateAndPassageRelocksIt()
    {
        AccessResult result = null;
        api.Swipe("CARD-0001", r => result = r, Assert.Fail);
        yield return new WaitUntil(() => result != null);
        Assert.IsTrue(result.granted);

        yield return new WaitForSeconds(0.6f); // braço gira até abrir
        Assert.IsTrue(turnstile.IsOpen);
        Assert.IsFalse(turnstile.barrier.enabled);

        yield return Walk(new Vector3(0, 0, 1), 4f); // atravessa a catraca e o sensor
        Assert.Greater(player.transform.position.z, 1.5f, "personagem não atravessou");

        yield return new WaitForSeconds(0.5f);
        Assert.IsFalse(turnstile.IsOpen, "PLC deveria travar após a passagem");

        string events = null;
        using (var req = UnityWebRequest.Get(api.baseUrl + "/api/events?limit=5"))
        {
            yield return req.SendWebRequest();
            events = req.downloadHandler.text;
        }
        StringAssert.Contains("\"passage\"", events);
    }

    IEnumerator Walk(Vector3 direction, float seconds)
    {
        player.transform.position = new Vector3(0, 1.05f, -2f);
        Physics.SyncTransforms();
        for (float t = 0; t < seconds; t += Time.deltaTime)
        {
            player.Move((direction * 2.5f + Vector3.down) * Time.deltaTime);
            yield return null;
        }
    }

    IEnumerator Post(string path, string json)
    {
        using (var req = new UnityWebRequest(api != null ? api.baseUrl + path : "http://127.0.0.1:8000" + path, "POST"))
        {
            req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));
            req.SetRequestHeader("Content-Type", "application/json");
            req.downloadHandler = new DownloadHandlerBuffer();
            yield return req.SendWebRequest();
        }
    }
}
