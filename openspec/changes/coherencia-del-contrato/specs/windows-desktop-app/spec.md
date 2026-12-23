# Spec Delta

## ADDED Requirements

### Requirement: Una sola ventana
El programa MUST abrir una sola ventana a la vez: abrirlo de nuevo MUST traer al frente la que ya está abierta, para que dos ventanas no sobrescriban el mismo proyecto.

#### Scenario: Doble clic otra vez
- **WHEN** se abre el programa estando ya abierto
- **THEN** aparece delante la ventana que ya estaba abierta y no se abre otra
