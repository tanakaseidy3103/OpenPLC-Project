using UnityEngine;

namespace AiPlcStudio
{
    /// Catraca: o braço só abre quando o backend informa GATE_UNLOCK = TRUE.
    /// Sem conexão, volta a fechar (estado seguro).
    public class Turnstile : MonoBehaviour
    {
        public PlcApiClient api;
        public Transform armPivot;
        public Collider barrier;
        public Renderer indicator;
        public float openAngle = 90f;
        public float speed = 240f;

        public bool IsOpen => api.GateUnlocked;

        void Update()
        {
            float target = IsOpen ? openAngle : 0f;
            var current = armPivot.localEulerAngles.y;
            armPivot.localRotation = Quaternion.Euler(0f, Mathf.MoveTowardsAngle(current, target, speed * Time.deltaTime), 0f);

            // Só deixa passar com o braço totalmente aberto.
            barrier.enabled = !(IsOpen && Mathf.Abs(Mathf.DeltaAngle(armPivot.localEulerAngles.y, openAngle)) < 5f);

            if (indicator != null)
            {
                var c = !api.Online ? Color.gray : IsOpen ? Color.green : Color.red;
                indicator.material.color = c;
                indicator.material.SetColor("_EmissionColor", c * 2f);
            }
        }
    }
}
