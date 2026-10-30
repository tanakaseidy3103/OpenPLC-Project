using UnityEngine;

namespace AiPlcStudio
{
    /// WASD relativo à câmera, Shift para correr. Usa o Input Manager clássico.
    [RequireComponent(typeof(CharacterController))]
    public class ThirdPersonController : MonoBehaviour
    {
        public Transform cameraTransform;
        public float walkSpeed = 2.5f;
        public float runSpeed = 5f;
        public float turnSpeed = 720f;
        public float gravity = -20f;

        CharacterController controller;
        float verticalVelocity;

        void Awake() => controller = GetComponent<CharacterController>();

        void Update()
        {
            var input = new Vector3(Input.GetAxisRaw("Horizontal"), 0f, Input.GetAxisRaw("Vertical"));
            input = Vector3.ClampMagnitude(input, 1f);

            var forward = Vector3.ProjectOnPlane(cameraTransform.forward, Vector3.up).normalized;
            var right = Vector3.Cross(Vector3.up, forward);
            var move = forward * input.z + right * input.x;

            if (move.sqrMagnitude > 0.001f)
            {
                var target = Quaternion.LookRotation(move);
                transform.rotation = Quaternion.RotateTowards(transform.rotation, target, turnSpeed * Time.deltaTime);
            }

            verticalVelocity = controller.isGrounded ? -1f : verticalVelocity + gravity * Time.deltaTime;
            var speed = Input.GetKey(KeyCode.LeftShift) ? runSpeed : walkSpeed;
            controller.Move((move * speed + Vector3.up * verticalVelocity) * Time.deltaTime);
        }
    }
}
