using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace AiPlcStudio
{
    // Espelha GET /api/state do backend FastAPI (backend/app/station.py).
    [Serializable] public class PlcInputs { public bool RFID_AUTHORIZED, EMERGENCY_ACTIVE, PASSAGE_SENSOR; }
    [Serializable] public class PlcOutputs { public bool GATE_UNLOCK; }
    [Serializable]
    public class PlcState
    {
        public string mode;
        public string mode_label;
        public bool connected;
        public PlcInputs inputs = new PlcInputs();
        public PlcOutputs outputs = new PlcOutputs();
    }
    [Serializable] public class AccessResult { public string card_id; public bool granted; public string reason; }
    [Serializable] class SwipeBody { public string card_id; }

    /// Único ponto de contato com o backend. O estado da catraca vem SEMPRE daqui;
    /// sem resposta da API, o Unity considera a catraca travada (estado seguro).
    public class PlcApiClient : MonoBehaviour
    {
        public string baseUrl = "http://127.0.0.1:8000";
        public float pollInterval = 0.2f;
        public float requestTimeout = 2f;

        public PlcState State { get; private set; }
        public bool Online { get; private set; }
        public string LastError { get; private set; }

        /// Seguro por padrão: só TRUE com backend online respondendo GATE_UNLOCK = TRUE.
        public bool GateUnlocked => Online && State != null && State.outputs.GATE_UNLOCK;

        void Start() => StartCoroutine(PollLoop());

        IEnumerator PollLoop()
        {
            while (true)
            {
                yield return RefreshState();
                yield return new WaitForSeconds(pollInterval);
            }
        }

        public IEnumerator RefreshState()
        {
            using (var req = UnityWebRequest.Get(baseUrl + "/api/state"))
            {
                req.timeout = Mathf.CeilToInt(requestTimeout);
                yield return req.SendWebRequest();
                if (req.result == UnityWebRequest.Result.Success)
                {
                    State = JsonUtility.FromJson<PlcState>(req.downloadHandler.text);
                    Online = true;
                    LastError = null;
                }
                else
                {
                    Online = false;
                    LastError = req.error;
                }
            }
        }

        public void Swipe(string cardId, Action<AccessResult> onResult, Action<string> onError)
        {
            var body = JsonUtility.ToJson(new SwipeBody { card_id = cardId });
            StartCoroutine(Post("/api/rfid/swipe", body, text =>
            {
                onResult(JsonUtility.FromJson<AccessResult>(text));
                StartCoroutine(RefreshState()); // atualiza a catraca sem esperar o próximo poll
            }, onError));
        }

        public void ReportPassage() =>
            StartCoroutine(Post("/api/sensors/passage", null, _ => StartCoroutine(RefreshState()), err => LastError = err));

        IEnumerator Post(string path, string json, Action<string> onOk, Action<string> onError)
        {
            using (var req = new UnityWebRequest(baseUrl + path, "POST"))
            {
                if (json != null)
                {
                    req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));
                    req.SetRequestHeader("Content-Type", "application/json");
                }
                req.downloadHandler = new DownloadHandlerBuffer();
                req.timeout = Mathf.CeilToInt(requestTimeout);
                yield return req.SendWebRequest();
                if (req.result == UnityWebRequest.Result.Success) onOk(req.downloadHandler.text);
                else onError(req.responseCode > 0 ? $"HTTP {req.responseCode}: {req.downloadHandler.text}" : req.error);
            }
        }
    }
}
