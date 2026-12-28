from sqlalchemy import Column, Integer, String, DateTime, Text
from sqlalchemy.sql import func

from app.core.database import Base


class FinancialDocument(Base):
    __tablename__ = "financial_documents"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    company_name = Column(String(255), nullable=False)
    fiscal_year = Column(Integer, nullable=True)
    file_path = Column(String(500), nullable=False)

    extracted_text = Column(Text, nullable=True)
    page_count = Column(Integer, nullable=True)

    status = Column(String(50), default="uploaded")
    created_at = Column(DateTime(timezone=True), server_default=func.now())