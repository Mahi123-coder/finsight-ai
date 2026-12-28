
from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    Text,
    Numeric,
    ForeignKey,
    Index
)
from sqlalchemy.sql import func

from app.core.database import Base


class FinancialMetric(Base):
    __tablename__ = "financial_metrics"

    id = Column(Integer, primary_key=True, index=True)

    document_id = Column(
        Integer,
        ForeignKey("financial_documents.id", ondelete="CASCADE"),
        nullable=False
    )

    metric_name = Column(String(100), nullable=False)

    value = Column(Numeric(24, 4), nullable=True)

    currency = Column(String(20), nullable=True)

    unit = Column(String(50), nullable=True)

    period = Column(String(50), nullable=True)

    source_text = Column(Text, nullable=True)

    page_number = Column(Integer, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        Index("ix_financial_metrics_document_id", "document_id"),
    )
