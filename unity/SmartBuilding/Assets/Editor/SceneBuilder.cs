using System.IO;
using AiPlcStudio;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

/// Gera a cena da recepção a partir de primitivas, com todas as referências ligadas.
/// Menu: AI PLC Studio > Build Reception Scene.  Batch: -executeMethod SceneBuilder.Build
public static class SceneBuilder
{
    const string ScenePath = "Assets/Scenes/Reception.unity";
    const string MaterialDir = "Assets/Materials";

    [MenuItem("AI PLC Studio/Build Reception Scene")]
    public static void Build()
    {
        ConfigureProject();
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

        var floorMat = Mat("Floor", new Color(0.78f, 0.78f, 0.8f));
        var wallMat = Mat("Wall", new Color(0.93f, 0.93f, 0.92f));
        var darkMat = Mat("DarkMetal", new Color(0.18f, 0.19f, 0.22f), 0.6f);
        var steelMat = Mat("Steel", new Color(0.75f, 0.77f, 0.8f), 0.9f);
        var woodMat = Mat("Wood", new Color(0.45f, 0.32f, 0.22f));
        var accentMat = Mat("Accent", new Color(0.1f, 0.45f, 0.9f));
        var playerMat = Mat("Player", new Color(0.95f, 0.55f, 0.15f));
        var readerLightMat = Mat("ReaderLight", Color.blue, 0f, true);
        var gateLightMat = Mat("GateLight", Color.red, 0f, true);

        // Iluminação
        var sun = new GameObject("Directional Light").AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.intensity = 1.1f;
        sun.shadows = LightShadows.Soft;
        sun.transform.rotation = Quaternion.Euler(50f, -30f, 0f);
        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(0.55f, 0.57f, 0.62f);

        // Sala 20 x 20 m (entrada em z = -10, área interna em z > 0)
        var room = new GameObject("Reception").transform;
        Box("Floor", room, new Vector3(0, -0.05f, 0), new Vector3(20, 0.1f, 20), floorMat);
        Box("Wall_N", room, new Vector3(0, 2, 10), new Vector3(20, 4, 0.2f), wallMat);
        Box("Wall_S_L", room, new Vector3(-6.5f, 2, -10), new Vector3(7, 4, 0.2f), wallMat);
        Box("Wall_S_R", room, new Vector3(6.5f, 2, -10), new Vector3(7, 4, 0.2f), wallMat);
        Box("Wall_E", room, new Vector3(10, 2, 0), new Vector3(0.2f, 4, 20), wallMat);
        Box("Wall_W", room, new Vector3(-10, 2, 0), new Vector3(0.2f, 4, 20), wallMat);
        Box("Accent_Stripe", room, new Vector3(0, 3.2f, 9.88f), new Vector3(20, 0.15f, 0.05f), accentMat);
        Box("Desk", room, new Vector3(5.5f, 0.55f, -4), new Vector3(3, 1.1f, 0.8f), woodMat);
        Box("Desk_Top", room, new Vector3(5.5f, 1.12f, -4), new Vector3(3.2f, 0.05f, 1f), darkMat);
        foreach (var x in new[] { -6f, 6f })
            Cylinder("Pillar", room, new Vector3(x, 2, 4), new Vector3(0.6f, 2, 0.6f), steelMat);
        Label(room, "AI PLC Studio — Smart Building", new Vector3(0, 3.6f, 9.85f), 0.35f, Color.black);
        Label(room, "RECEPÇÃO", new Vector3(5.5f, 1.6f, -4.45f), 0.25f, Color.black);

        // Linha de bloqueio em z = 0: divisórias + catraca no centro (vão de x = -0.6 a 0.6)
        Box("Partition_L", room, new Vector3(-5.6f, 0.55f, 0), new Vector3(8.8f, 1.1f, 0.1f), darkMat);
        Box("Partition_R", room, new Vector3(5.6f, 0.55f, 0), new Vector3(8.8f, 1.1f, 0.1f), darkMat);

        var gateRoot = new GameObject("Turnstile").transform;
        Box("Cabinet_L", gateRoot, new Vector3(-0.9f, 0.5f, 0), new Vector3(0.6f, 1f, 1.4f), steelMat);
        Box("Cabinet_R", gateRoot, new Vector3(0.9f, 0.5f, 0), new Vector3(0.6f, 1f, 1.4f), steelMat);
        var pivot = new GameObject("ArmPivot").transform;
        pivot.SetParent(gateRoot);
        pivot.localPosition = new Vector3(-0.6f, 0.85f, 0);
        var arm = Box("Arm", pivot, new Vector3(0.575f, 0, 0), new Vector3(1.15f, 0.08f, 0.08f), steelMat);
        var gateLight = Sphere("Indicator", gateRoot, new Vector3(0.9f, 1.08f, -0.5f), 0.12f, gateLightMat);

        // Leitor RFID na face de entrada do gabinete esquerdo
        var readerGo = Box("RfidReader", gateRoot, new Vector3(-0.9f, 1.15f, -0.55f), new Vector3(0.22f, 0.3f, 0.06f), darkMat);
        var readerLight = Box("ReaderLight", readerGo.transform, new Vector3(0, 0.3f, -0.6f), new Vector3(0.8f, 0.12f, 0.4f), readerLightMat);
        Label(gateRoot, "RFID", new Vector3(-0.9f, 1.38f, -0.6f), 0.08f, Color.white);

        var sensorGo = new GameObject("PassageSensor");
        sensorGo.transform.SetParent(gateRoot);
        sensorGo.transform.localPosition = new Vector3(0, 1, 1.2f);
        var sensorCol = sensorGo.AddComponent<BoxCollider>();
        sensorCol.isTrigger = true;
        sensorCol.size = new Vector3(1.2f, 2, 0.4f);

        // Personagem
        var player = GameObject.CreatePrimitive(PrimitiveType.Capsule);
        player.name = "Player";
        player.tag = "Player";
        player.transform.position = new Vector3(0, 1.05f, -6);
        Object.DestroyImmediate(player.GetComponent<CapsuleCollider>());
        player.GetComponent<Renderer>().sharedMaterial = playerMat;
        var cc = player.AddComponent<CharacterController>();
        cc.height = 2f;
        cc.radius = 0.3f;
        Box("Visor", player.transform, new Vector3(0, 0.55f, 0.4f), new Vector3(0.6f, 0.15f, 0.25f), darkMat);
        var controller = player.AddComponent<ThirdPersonController>();

        var camGo = new GameObject("Main Camera");
        camGo.tag = "MainCamera";
        camGo.AddComponent<Camera>().fieldOfView = 60f;
        camGo.AddComponent<AudioListener>();
        var cam = camGo.AddComponent<ThirdPersonCamera>();
        cam.target = player.transform;
        controller.cameraTransform = camGo.transform;

        // Sistemas: cliente da API e HUD
        var systems = new GameObject("PlcSystems");
        var api = systems.AddComponent<PlcApiClient>();

        var turnstile = gateRoot.gameObject.AddComponent<Turnstile>();
        turnstile.api = api;
        turnstile.armPivot = pivot;
        turnstile.barrier = arm.GetComponent<Collider>();
        turnstile.indicator = gateLight.GetComponent<Renderer>();
        turnstile.openAngle = -90f; // gira para dentro, longe de quem está entrando

        var reader = readerGo.AddComponent<RfidReader>();
        reader.api = api;
        reader.player = player.transform;
        reader.statusLight = readerLight.GetComponent<Renderer>();

        var sensor = sensorGo.AddComponent<PassageSensor>();
        sensor.api = api;
        sensor.turnstile = turnstile;

        var hud = systems.AddComponent<Hud>();
        hud.api = api;
        hud.reader = reader;
        hud.turnstile = turnstile;

        Directory.CreateDirectory("Assets/Scenes");
        EditorSceneManager.SaveScene(scene, ScenePath);
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        AssetDatabase.SaveAssets();
        Debug.Log("[SceneBuilder] Cena gerada: " + ScenePath);
    }

    static void ConfigureProject()
    {
        PlayerSettings.runInBackground = true;                              // continua sincronizando fora de foco
        PlayerSettings.insecureHttpOption = InsecureHttpOption.AlwaysAllowed; // backend local em http://127.0.0.1
    }

    static Material Mat(string name, Color color, float metallic = 0f, bool emissive = false)
    {
        Directory.CreateDirectory(MaterialDir);
        var path = $"{MaterialDir}/{name}.mat";
        var mat = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (mat == null)
        {
            mat = new Material(Shader.Find("Standard"));
            AssetDatabase.CreateAsset(mat, path);
        }
        mat.color = color;
        mat.SetFloat("_Metallic", metallic);
        mat.SetFloat("_Glossiness", 0.5f);
        if (emissive)
        {
            mat.EnableKeyword("_EMISSION");
            mat.SetColor("_EmissionColor", color * 2f);
        }
        EditorUtility.SetDirty(mat);
        return mat;
    }

    static GameObject Box(string name, Transform parent, Vector3 localPos, Vector3 scale, Material mat) =>
        Primitive(PrimitiveType.Cube, name, parent, localPos, scale, mat);

    static GameObject Cylinder(string name, Transform parent, Vector3 localPos, Vector3 scale, Material mat) =>
        Primitive(PrimitiveType.Cylinder, name, parent, localPos, scale, mat);

    static GameObject Sphere(string name, Transform parent, Vector3 localPos, float size, Material mat)
    {
        var go = Primitive(PrimitiveType.Sphere, name, parent, localPos, Vector3.one * size, mat);
        Object.DestroyImmediate(go.GetComponent<Collider>());
        return go;
    }

    static GameObject Primitive(PrimitiveType type, string name, Transform parent, Vector3 localPos, Vector3 scale, Material mat)
    {
        var go = GameObject.CreatePrimitive(type);
        go.name = name;
        go.transform.SetParent(parent, false);
        go.transform.localPosition = localPos;
        go.transform.localScale = scale;
        go.GetComponent<Renderer>().sharedMaterial = mat;
        return go;
    }

    static void Label(Transform parent, string text, Vector3 pos, float size, Color color)
    {
        var go = new GameObject("Label_" + text);
        go.transform.SetParent(parent, false);
        go.transform.position = pos;
        go.transform.rotation = Quaternion.identity; // texto voltado para -z (quem entra)
        var tm = go.AddComponent<TextMesh>();
        tm.text = text;
        tm.fontSize = 64;
        tm.characterSize = size * 10f / tm.fontSize; // altura da linha ≈ size metros
        tm.anchor = TextAnchor.MiddleCenter;
        tm.color = color;
    }
}
