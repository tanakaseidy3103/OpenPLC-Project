using UnityEngine;

namespace AiPlcStudio
{
    /// Sensor de passagem virtual logo após a catraca. Ao detectar o personagem,
    /// envia POST /api/sensors/passage; o PLC então trava a catraca atrás dele.
    [RequireComponent(typeof(BoxCollider))]
    public class PassageSensor : MonoBehaviour
    {
        public PlcApiClient api;
        public Turnstile turnstile;

        void Reset() => GetComponent<BoxCollider>().isTrigger = true;

        void OnTriggerEnter(Collider other)
        {
            // Só conta passagem pela catraca liberada (não quem volta pelo outro lado com ela travada).
            if (other.CompareTag("Player") && turnstile.IsOpen) api.ReportPassage();
        }
    }
}
