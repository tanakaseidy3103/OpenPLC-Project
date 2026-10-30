using UnityEngine;

namespace AiPlcStudio
{
    /// Câmera orbital em terceira pessoa. Mouse gira; Esc libera o cursor; clique captura de novo.
    public class ThirdPersonCamera : MonoBehaviour
    {
        public Transform target;
        public Vector3 pivotOffset = new Vector3(0f, 1.5f, 0f);
        public float distance = 4f;
        public float sensitivity = 3f;
        public float minPitch = -20f, maxPitch = 60f;

        float yaw, pitch = 15f;

        void Start()
        {
            yaw = target.eulerAngles.y;
            LockCursor(true);
        }

        void LateUpdate()
        {
            if (Input.GetKeyDown(KeyCode.Escape)) LockCursor(false);
            if (Input.GetMouseButtonDown(0)) LockCursor(true);

            if (Cursor.lockState == CursorLockMode.Locked)
            {
                yaw += Input.GetAxis("Mouse X") * sensitivity;
                pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * sensitivity, minPitch, maxPitch);
            }

            var pivot = target.position + pivotOffset;
            var rotation = Quaternion.Euler(pitch, yaw, 0f);
            var wanted = pivot - rotation * Vector3.forward * distance;

            // Evita que a câmera atravesse paredes.
            if (Physics.Linecast(pivot, wanted, out var hit, ~0, QueryTriggerInteraction.Ignore) && hit.transform != target)
                wanted = hit.point + hit.normal * 0.2f;

            transform.SetPositionAndRotation(wanted, rotation);
        }

        static void LockCursor(bool locked)
        {
            Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !locked;
        }
    }
}
