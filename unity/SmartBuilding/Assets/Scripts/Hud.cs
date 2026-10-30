using UnityEngine;

namespace AiPlcStudio
{
    /// HUD em IMGUI (sem pacotes extras): modo do PLC, conexão, prompt do leitor e resultado.
    public class Hud : MonoBehaviour
    {
        public PlcApiClient api;
        public RfidReader reader;
        public Turnstile turnstile;

        GUIStyle banner, box, big;

        void OnGUI()
        {
            if (banner == null) CreateStyles();
            float w = Screen.width;

            // Modo sempre visível: simulação NÃO é o OpenPLC.
            string modeText;
            Color modeColor;
            if (!api.Online) { modeText = "SEM CONEXÃO COM O BACKEND — catraca travada (estado seguro)"; modeColor = new Color(0.6f, 0.1f, 0.1f, 0.9f); }
            else if (api.State.mode == "simulation") { modeText = "MODO SIMULAÇÃO — " + api.State.mode_label; modeColor = new Color(0.55f, 0.4f, 0f, 0.9f); }
            else { modeText = "MODO " + api.State.mode.ToUpper() + " — " + api.State.mode_label; modeColor = new Color(0.6f, 0.1f, 0.1f, 0.9f); }
            DrawBox(new Rect(0, 0, w, 32), modeColor, modeText, banner);

            // Painel de estado (canto superior esquerdo).
            string gate = !api.Online ? "DESCONHECIDO" : turnstile.IsOpen ? "LIBERADA" : "TRAVADA";
            string status =
                $"Catraca: {gate}\n" +
                $"Cartão: {RfidReader.Cards[reader.SelectedCard]} ({RfidReader.CardLabels[reader.SelectedCard]})\n" +
                (api.Online && api.State.inputs.EMERGENCY_ACTIVE ? "⚠ BLOQUEIO OPERACIONAL ATIVO\n" : "") +
                "\n[1/2/3] trocar cartão  [WASD] andar  [Shift] correr\n[Mouse] câmera  [Esc] liberar cursor";
            DrawBox(new Rect(12, 44, 340, 120), new Color(0, 0, 0, 0.6f), status, box);

            // Prompt e resultado (centro inferior).
            if (reader.Message != null)
                DrawBox(new Rect(w / 2 - 260, Screen.height - 150, 520, 50),
                    reader.MessageIsError ? new Color(0.6f, 0.1f, 0.1f, 0.85f) : new Color(0.1f, 0.5f, 0.2f, 0.85f), reader.Message, big);
            else if (reader.PlayerInRange)
                DrawBox(new Rect(w / 2 - 260, Screen.height - 150, 520, 50), new Color(0, 0, 0, 0.7f),
                    "Pressione E para aproximar cartão", big);
        }

        static void DrawBox(Rect r, Color bg, string text, GUIStyle style)
        {
            var old = GUI.color;
            GUI.color = bg;
            GUI.DrawTexture(r, Texture2D.whiteTexture);
            GUI.color = old;
            GUI.Label(r, text, style);
        }

        void CreateStyles()
        {
            banner = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontSize = 15, fontStyle = FontStyle.Bold };
            box = new GUIStyle(GUI.skin.label) { fontSize = 13, padding = new RectOffset(10, 10, 8, 8) };
            big = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontSize = 20, fontStyle = FontStyle.Bold };
            banner.normal.textColor = box.normal.textColor = big.normal.textColor = Color.white;
        }
    }
}
