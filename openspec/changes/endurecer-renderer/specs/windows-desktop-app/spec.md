# Spec Delta

## ADDED Requirements

### Requirement: Ventana limitada al programa
La ventana del programa MUST mostrar solo la interfaz que sirve el propio programa: MUST cancelar cualquier navegación a otra dirección y MUST NOT dar acceso a sus funciones a ninguna otra página. Al arrancar, el programa MUST cambiar solo sus propios ficheros.

#### Scenario: Navegación externa
- **WHEN** algo intenta llevar la ventana a una dirección de internet
- **THEN** la ventana sigue en la interfaz del programa

#### Scenario: Programa copiado en Descargas
- **WHEN** el contenido del ZIP se copia directamente en una carpeta con otros ficheros descargados y se abre el programa
- **THEN** los demás ficheros conservan su marca de descargados de internet
