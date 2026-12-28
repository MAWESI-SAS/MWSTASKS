# Copyright (c) 2026-present MAWESI S.A.S.
# SPDX-License-Identifier: AGPL-3.0-only
from types import SimpleNamespace

from celery import shared_task
from celery.signals import task_failure, task_retry

from plane_mawesi import worker_log


@shared_task(name="plane_mawesi.tests.rompe")
def rompe(texto):
    raise ValueError("algo salió mal")


def test_una_falla_queda_en_el_log_sin_los_argumentos(mocker):
    log = mocker.patch.object(worker_log, "logger")
    rompe.apply(args=["dato privado"])
    (msg, *args), kwargs = log.error.call_args
    assert msg % tuple(args) == f"Falló la tarea plane_mawesi.tests.rompe [{args[1]}]: ValueError"
    assert kwargs["exc_info"][0] is ValueError
    assert "dato privado" not in str(log.error.call_args)


def test_un_reintento_queda_en_el_log(mocker):
    log = mocker.patch.object(worker_log, "logger")
    task_retry.send(sender=rompe, request=SimpleNamespace(id="1"), reason=TimeoutError())
    assert log.warning.call_args.args[1:] == ("plane_mawesi.tests.rompe", "1", "TimeoutError")


def test_estan_conectadas():
    assert task_failure.has_listeners(rompe) and task_retry.has_listeners(rompe)
