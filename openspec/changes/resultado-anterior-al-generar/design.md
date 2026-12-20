# Design

## Context

- `renderOutcome` (`web/src/app/video-view.ts`) toma `lastFinished(jobs, project.id)`, el último vídeo no activo del proyecto, y lo enseña siempre salvo mientras `preparing` es verdadero. Con un vídeo en marcha, el avance (`renderProcess`) y el resultado anterior se ven a la vez en la misma tarjeta (`result`).
- `runningJob(jobs)` devuelve el vídeo en marcha de cualquier proyecto; `renderProcess` ya lo usa para el avance, con el nombre del otro proyecto si no es este.

Motivación y alcance: ver `proposal.md`. Requisitos: ver `specs/video-queue/spec.md`.

## Goals / Non-Goals

**Goals:**
- Que la tarjeta nunca muestre a la vez el avance de un vídeo y el resultado de otro.

**Non-Goals:**
- Cambiar los textos de resultado, la barra de estado o «Trabajos pendientes».

## Decisions

### D1. El resultado se oculta con la misma condición que ya lo oculta al preparar

En `renderOutcome`, `ended` es `null` si `preparing` **o** `runningJob(jobs)` existe. Con eso se apagan en un solo sitio el texto del resultado, los avisos, **Abrir carpeta** (`finishedJob`) y el estilo de error, porque todos salen de `ended`. La tarjeta (`result.hidden`) sigue visible por el avance.

*Alternativa descartada*: borrar el resultado al pulsar **Generar vídeo**. Solo cubre ese botón; no cubre el vídeo de otro proyecto que arranca, ni el siguiente de la cola, ni el vídeo que empieza solo al volver a abrir.

### D2. Solo cuenta el que está en marcha, no el que espera

Un vídeo esperando (cola en pausa o detrás de otro) no tiene avance; mientras no haya ninguno en marcha, el resultado anterior se sigue viendo. Cuando uno pasa a marcha, el avance sustituye al resultado.

## Risks / Trade-offs

- [Se pierde de vista un «Vídeo terminado» al encolar otro justo después] → Vuelve al acabar el siguiente y sigue en «Trabajos pendientes» y la barra de estado.

## Migration Plan

Sin migración: solo cambia qué se ve. Revertir es deshacer el PR.
