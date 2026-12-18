"""Shared schema for static findings and later verification."""
from typing import Literal

from pydantic import BaseModel, Field

EvidenceStatus = Literal["detected", "inferred", "verified", "unknown"]
EnvixStatus = Literal[
    "queued", "scanning", "analyzing", "resolving", "awaiting_approval",
    "executing", "verifying", "completed", "failed", "partial", "cancelled",
]


class Evidence(BaseModel):
    name: str | int
    source: str
    status: EvidenceStatus = "unknown"


class Requirement(Evidence):
    name: str
    specifier: str = "any"


class EnvironmentMetadata(BaseModel):
    languages: list[str] = Field(default_factory=list)
    frameworks: list[str] = Field(default_factory=list)
    system_dependencies: list[str] = Field(default_factory=list)
    env_vars: list[str] = Field(default_factory=list)
    external_services: list[str] = Field(default_factory=list)
    ports: list[int] = Field(default_factory=list)
    evidence: dict[str, list[Evidence]] = Field(default_factory=dict)
