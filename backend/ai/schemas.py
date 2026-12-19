"""Pydantic schemas for Envix AI diagnosis, diff cards, and recovery attempts."""

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

ConfidenceLevel = Literal["high", "medium", "low"]
RiskLevel = Literal["low", "medium", "high"]


def _normalize_level(value: Any, allowed: tuple[str, ...], default: str) -> str:
    """Normalize string level values while keeping strict Literal validation."""
    if isinstance(value, str):
        cleaned = value.strip().lower()
        if cleaned in allowed:
            return cleaned
    return default


class ProposedFileFix(BaseModel):
    """Single proposed file modification with unified diff for UI rendering."""

    filename: str = Field(..., min_length=1, description="Relative path inside repository.")
    original_content: str = Field(
        default="",
        description="Original file snippet or contents read safely from workspace repo.",
    )
    proposed_content: str = Field(
        default="",
        description="Full proposed replacement file content for review.",
    )
    diff_lines: list[str] = Field(
        default_factory=list,
        description="Unified diff lines (+ / - / context) for UI diff cards.",
    )
    explanation: str = Field(
        default="",
        description="Beginner-friendly explanation of what changed and why.",
    )
    risk: RiskLevel = Field(
        default="medium",
        description="Estimated risk of applying this file change.",
    )

    @field_validator("filename")
    @classmethod
    def _validate_filename(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("filename must not be empty.")
        return cleaned

    @field_validator("risk", mode="before")
    @classmethod
    def _normalize_risk(cls, value: Any) -> str:
        if isinstance(value, str) and value.strip().lower() in ("low", "medium", "high"):
            return value.strip().lower()
        raise ValueError("risk must be 'low', 'medium', or 'high'.")


class AIDiagnosisPayload(BaseModel):
    """Strict schema validating the JSON object returned by Groq AI."""

    problem_summary: str = Field(..., min_length=1)
    evidence_used: list[str] = Field(default_factory=list)
    likely_causes: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = "medium"
    uncertainty: str | None = None
    affected_component: str | None = None
    why_fix_works: str = ""
    required_user_action: str = ""
    verification_step: str = ""
    proposed_files: list[ProposedFileFix] = Field(default_factory=list)

    @field_validator("problem_summary")
    @classmethod
    def _validate_summary(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("problem_summary must not be empty.")
        return cleaned

    @field_validator("confidence", mode="before")
    @classmethod
    def _validate_confidence(cls, value: Any) -> str:
        if isinstance(value, str) and value.strip().lower() in ("high", "medium", "low"):
            return value.strip().lower()
        raise ValueError("confidence must be 'high', 'medium', or 'low'.")


class AIDiagnosisResponse(BaseModel):
    """Full response returned by diagnose_run_with_groq and /api/ai/explain."""

    run_id: str
    ai_available: bool
    model_used: str
    sanitization_applied: bool = True

    # Structured diagnosis fields
    problem_summary: str
    evidence_used: list[str] = Field(default_factory=list)
    likely_causes: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = "low"
    uncertainty: str | None = None
    affected_component: str | None = None
    why_fix_works: str | None = None
    required_user_action: str | None = None
    verification_step: str | None = None
    proposed_files: list[ProposedFileFix] = Field(default_factory=list)
    version_analysis: dict[str, Any] | None = None

    # Legacy aliases kept for existing frontend panels and tests
    root_cause: str
    evidence: list[str] = Field(default_factory=list)
    explanation: str = ""
    suggested_fix: str | None = None

    error: str | None = None


class RecoveryAttemptRequest(BaseModel):
    """Request payload for running a user-approved recovery attempt."""

    run_id: str
    filename: str
    proposed_content: str
    approved: bool = False
    command: str | None = None


class RecoveryAttemptRecord(BaseModel):
    """Persisted record of one recovery attempt in workspace/<run_id>/recovery_history.json."""

    attempt: int
    timestamp_utc: str
    file_changed: str
    install_status: str
    install_exit_code: int | None = None
    exec_status: str | None = None
    exec_exit_code: int | None = None
    status: str
    error_details: str | None = None


class RecoveryHistoryResponse(BaseModel):
    """Response payload for reading recovery attempt history."""

    run_id: str
    max_attempts: int
    attempts_used: int
    attempts_remaining: int
    attempts: list[RecoveryAttemptRecord] = Field(default_factory=list)


class ChatMessage(BaseModel):
    """Single message turn in the Ask Envix project Q&A chat."""

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)


class AIChatRequest(BaseModel):
    """Request payload for asking questions about an analyzed repository."""

    run_id: str
    question: str = Field(..., min_length=1, max_length=1000)
    history: list[ChatMessage] = Field(default_factory=list)


class AIChatResponse(BaseModel):
    """Grounded AI answer about the analyzed repository and its recovery status."""

    run_id: str
    ai_available: bool
    answer: str
    suggested_questions: list[str] = Field(default_factory=list)
    error: str | None = None
