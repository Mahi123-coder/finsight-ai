from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI

from app.config import settings
from app.core.database import Base, engine

# Import models so SQLAlchemy registers their tables.
from app.models.financial_metric import FinancialMetric
from app.models.document import FinancialDocument
from app.models.document_chunk import DocumentChunk
from app.api.documents import router as documents_router
from app.api.qa import router as qa_router
from app.api.risk import router as risk_router
from app.api.comparison import router as comparison_router
# Create database tables if they don't already exist.
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://finsight-ai-vugm.onrender.com",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



@app.get("/")
def home():
    return {
        "message": "Welcome to FinSight AI!",
        "status": "Backend is running successfully",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


app.include_router(documents_router)
app.include_router(qa_router)
app.include_router(risk_router)
app.include_router(comparison_router)
