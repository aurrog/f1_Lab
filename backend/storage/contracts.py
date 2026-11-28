from typing import Any, Protocol
from dataclasses import dataclass

from backend.app.core.models import RepositoryQuery


CacheData = dict[str, Any] | list[dict[str, Any]]


@dataclass
class RepositoryFileLoadError:
    message:str


class BaseRepository(Protocol):
    def get(self, query: RepositoryQuery) -> CacheData | None: ...
    def write(self, query_id: str, data: CacheData) -> None: ...
