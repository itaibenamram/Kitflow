extends GPUParticles2D
## Hit sparks. Not UI: effects may use colours of their own, and the audit leaves this folder alone.

func _ready() -> void:
	modulate = Color(1.0, 0.8, 0.3)
	position = Vector2(4, 4)
