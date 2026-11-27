PYTHON ?= python

.PHONY: run test lint bench reset scenarios contracts

run:
	$(PYTHON) -m carerelay.main

test:
	$(PYTHON) -m coverage run -m pytest -m "not live_groq"
	$(PYTHON) -m coverage report

lint:
	$(PYTHON) -m ruff check src tests
	$(PYTHON) -m mypy src
	$(PYTHON) -m importlinter.cli
	$(PYTHON) -m vulture src --min-confidence 80

bench:
	$(PYTHON) -m pytest tests/perf -m "not live_groq" -v -s

reset:
	$(PYTHON) -m carerelay.seed.reset

scenarios:
	$(PYTHON) -m carerelay.seed.scenarios run all

contracts:
	$(PYTHON) -m carerelay.api.contracts
