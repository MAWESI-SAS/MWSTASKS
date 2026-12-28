# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
"""Respuestas de error fijas. Cada pedido recibe un objeto nuevo.

Antes eran constantes (`FORBIDDEN = Response(...)`). Los middlewares escriben cookies y headers sobre la respuesta, así
que lo que recibía una persona (por ejemplo, la orden de borrar su cookie de sesión) le llegaba también a la siguiente.
"""
from rest_framework.response import Response


def fixed_error(message: str, status: int):
    """`NOT_FOUND = fixed_error("No existe.", 404)` y después `return NOT_FOUND()`."""
    def build() -> Response:
        return Response({"error": message}, status=status)
    return build
