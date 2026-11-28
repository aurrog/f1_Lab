import logging
from pathlib import Path
from tempfile import NamedTemporaryFile
from backend.app.core.models import RepositoryQuery
from backend.app.db.connection import DataBase
from backend.storage.contracts import CacheData
import json

logger=logging.getLogger(__name__)



class Repository:
    def __init__(self, database: DataBase, dir_path: Path):
        self.dir_path=dir_path
        self.database=database

    # def get(self, query: RepositoryQuery)->int:

    def get(self, query: RepositoryQuery) -> CacheData | None:
        cached=self.database.fetch_one(
            'SELECT file_path FROM cached_responses WHERE id_generated = ?', 
            (query.get_id(),),
        )

        if cached is None:
            return None

        file_path=self.dir_path / cached['file_path']
        try:
            return self.get_from_storage(file_path) or None
        except (FileNotFoundError, json.JSONDecodeError, UnicodeDecodeError):
            logger.warning("Непригодный кеш: %s", file_path, exc_info=True)
            return None


    def write(self, query_id: str, data: CacheData) -> None:
        if not data:
            return

        filename=f'{query_id}.json'
        temp_file=NamedTemporaryFile(mode='w', dir=self.dir_path, delete=False)
        temp_path=Path(temp_file.name)
        try:
            with temp_file:
                json.dump(data, temp_file, indent=4, allow_nan=False)
            temp_path.replace(self.dir_path / filename)
        finally:
            temp_path.unlink(missing_ok=True)

        self.database.execute('''
            INSERT INTO cached_responses (id_generated, file_path)
            VALUES (?, ?)
            ON CONFLICT(id_generated)
            DO UPDATE SET file_path= excluded.file_path
        ''', (query_id, filename))


    def get_from_storage(self, file_path: Path) -> CacheData:
        with open(file_path, 'r') as f:
            return json.load(f)
