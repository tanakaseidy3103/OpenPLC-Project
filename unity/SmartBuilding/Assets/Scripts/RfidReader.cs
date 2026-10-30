using UnityEngine;

namespace AiPlcStudio
{
    /// Leitor RFID virtual. Perto dele, E envia POST /api/rfid/swipe.
    /// O leitor NÃO abre a catraca: quem decide é o PLC (via GATE_UNLOCK).
    public class RfidReader : MonoBehaviour
    {
        public PlcApiClient api;
        public Transform player;
        public Renderer statusLight;
        public float interactRange = 1.8f;
        public float messageSeconds = 3f;

        // Teclas 1/2/3 escolhem o cartão do personagem (cartões de demonstração do backend).
        public static readonly string[] Cards = { "CARD-0001", "CARD-0002", "CARD-9999" };
        public static readonly string[] CardLabels = { "autorizado", "bloqueado", "não cadastrado" };

        public int SelectedCard { get; private set; }
        public bool PlayerInRange { get; private set; }
        public string Message { get; private set; }
        public bool MessageIsError { get; private set; }

        bool waiting;
        float messageUntil;

        void Update()
        {
            for (int i = 0; i < Cards.Length; i++)
                if (Input.GetKeyDown(KeyCode.Alpha1 + i)) SelectedCard = i;

            PlayerInRange = Vector3.Distance(player.position, transform.position) <= interactRange;
            if (PlayerInRange && !waiting && Input.GetKeyDown(KeyCode.E)) SwipeCard();

            if (Time.time > messageUntil) Message = null;
            UpdateLight();
        }

        void SwipeCard()
        {
            waiting = true;
            api.Swipe(Cards[SelectedCard], result =>
            {
                waiting = false;
                Show(result.granted ? "Acesso autorizado" : "Acesso negado — " + ReasonText(result.reason), !result.granted);
            }, error =>
            {
                waiting = false;
                Show("Falha na comunicação: " + error, true);
            });
        }

        void Show(string text, bool isError)
        {
            Message = text;
            MessageIsError = isError;
            messageUntil = Time.time + messageSeconds;
        }

        void UpdateLight()
        {
            if (statusLight == null) return;
            Color c = !api.Online ? Color.gray
                : Message != null ? (MessageIsError ? Color.red : Color.green)
                : new Color(0.2f, 0.5f, 1f);
            statusLight.material.color = c;
            statusLight.material.SetColor("_EmissionColor", c * 2f);
        }

        static string ReasonText(string reason)
        {
            switch (reason)
            {
                case "unknown_card": return "cartão não cadastrado";
                case "card_not_authorized": return "cartão bloqueado";
                case "plc_kept_locked": return "PLC manteve a catraca travada";
                default: return reason;
            }
        }
    }
}
