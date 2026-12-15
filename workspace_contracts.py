"""Legacy workspace wire contracts. Keep snapshot compatibility here."""
from typing import Annotated
from pydantic import BaseModel, Field, TypeAdapter, ConfigDict


class Entry(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    id: str = Field(min_length=1)
    type: str
    title: str
    date: str
    time: str
    project: str
    body: str
    done: bool
    color: str
    star: bool
    priority: str
    folder: str | None = None
    links: list[str] | None = None
    identities: list[str] | None = None
    meta: dict[str, str] | None = None
    files: list[dict[str,str]] | None = None
    demo: bool | None = None
    status: str | None = None
    person: str | None = None
    parent: str | None = None
    tags: str | None = None
    checklist: str | None = None
    comments: str | None = None
    history: list[str] | None = None
    depends: str | None = None
    repeat: str | None = None
    alarm: str | None = None
    fired: str | None = None
    calendar: str | None = None
    details: str | None = None
    place: str | None = None
    endDay: str | None = None
    allDay: bool | None = None
    link: str | None = None
    milestone: str | None = None


Snapshot = Annotated[list[Entry], Field(max_length=50000)]
class Bundle(BaseModel):
    demo: bool
    items: Snapshot


class WorkspaceChanges(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    upserts: Snapshot = Field(default_factory=list)
    deletes: list[str] = Field(default_factory=list, max_length=50000)
    order: list[str] | None = Field(default=None, max_length=50000)
    demo: bool


codec = TypeAdapter(Bundle)


