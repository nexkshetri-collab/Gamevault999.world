"""
Custom Exceptions and Global Exception Handlers
Standard error envelope compliance for Admin API Contract
"""
from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from typing import Optional, Dict, Any
import logging
import traceback

from shared.responses import error_envelope, ErrorCodes

logger = logging.getLogger(__name__)


# ========================================
# Legacy Exceptions (backward compatible)
# ========================================

class AppException(HTTPException):
    """Base application exception (legacy)"""
    def __init__(self, status_code: int, detail: str):
        super().__init__(status_code=status_code, detail=detail)


class NotFoundError(AppException):
    """Resource not found (legacy)"""
    def __init__(self, resource: str = "Resource"):
        super().__init__(status_code=404, detail=f"{resource} not found")


class UnauthorizedError(AppException):
    """Not authenticated (legacy)"""
    def __init__(self, detail: str = "Not authenticated"):
        super().__init__(status_code=401, detail=detail)


class ForbiddenError(AppException):
    """Not authorized (legacy)"""
    def __init__(self, detail: str = "Access denied"):
        super().__init__(status_code=403, detail=detail)


# ========================================
# Contract-Compliant Exceptions
# ========================================

class ContractException(HTTPException):
    """Base exception that conforms to contract error envelope"""
    
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Optional[Dict[str, Any]] = None
    ):
        self.code = code
        self.details = details
        super().__init__(status_code=status_code, detail=message)


class UnauthorizedException(ContractException):
    """401 Unauthorized"""
    def __init__(self, message: str = "Authentication required", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code=ErrorCodes.UNAUTHORIZED,
            message=message,
            details=details
        )


class ForbiddenException(ContractException):
    """403 Forbidden"""
    def __init__(self, message: str = "Access denied", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            code=ErrorCodes.FORBIDDEN,
            message=message,
            details=details
        )


class NotFoundException(ContractException):
    """404 Not Found"""
    def __init__(self, message: str = "Resource not found", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            code=ErrorCodes.NOT_FOUND,
            message=message,
            details=details
        )


class ConflictException(ContractException):
    """409 Conflict"""
    def __init__(self, message: str = "Resource conflict", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            code=ErrorCodes.CONFLICT,
            message=message,
            details=details
        )


class InvalidStateTransitionException(ContractException):
    """409 Invalid State Transition"""
    def __init__(self, message: str = "Invalid state transition", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            code=ErrorCodes.INVALID_STATE_TRANSITION,
            message=message,
            details=details
        )


class UnprocessableEntityException(ContractException):
    """422 Unprocessable Entity"""
    def __init__(self, message: str = "Business rule violation", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code=ErrorCodes.UNPROCESSABLE_ENTITY,
            message=message,
            details=details
        )


class RateLimitedException(ContractException):
    """429 Rate Limited"""
    def __init__(self, message: str = "Too many requests", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code=ErrorCodes.RATE_LIMITED,
            message=message,
            details=details
        )


class ValidationException(ContractException):
    """400 Validation Error"""
    def __init__(self, message: str = "Validation failed", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            code=ErrorCodes.VALIDATION_ERROR,
            message=message,
            details=details
        )


class BadRequestException(ContractException):
    """400 Bad Request"""
    def __init__(self, message: str = "Bad request", details: Optional[Dict] = None):
        super().__init__(
            status_code=status.HTTP_400_BAD_REQUEST,
            code=ErrorCodes.BAD_REQUEST,
            message=message,
            details=details
        )


# ========================================
# Exception Handlers
# ========================================

async def contract_exception_handler(request: Request, exc: ContractException) -> JSONResponse:
    """Handle ContractException with standard envelope"""
    return JSONResponse(
        status_code=exc.status_code,
        content=error_envelope(
            code=exc.code,
            message=exc.detail,
            details=exc.details
        )
    )


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """Handle standard HTTPException with contract envelope"""
    # Map status codes to error codes
    code_map = {
        400: ErrorCodes.BAD_REQUEST,
        401: ErrorCodes.UNAUTHORIZED,
        403: ErrorCodes.FORBIDDEN,
        404: ErrorCodes.NOT_FOUND,
        409: ErrorCodes.CONFLICT,
        422: ErrorCodes.UNPROCESSABLE_ENTITY,
        429: ErrorCodes.RATE_LIMITED,
        500: ErrorCodes.INTERNAL_ERROR,
    }
    
    error_code = code_map.get(exc.status_code, ErrorCodes.INTERNAL_ERROR)
    message = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    
    return JSONResponse(
        status_code=exc.status_code,
        content=error_envelope(
            code=error_code,
            message=message,
            details=None
        )
    )


async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Handle Pydantic validation errors with contract envelope"""
    errors = exc.errors()
    
    # Format validation errors
    details = {
        "errors": [
            {
                "field": ".".join(str(loc) for loc in err.get("loc", [])),
                "message": err.get("msg", "Invalid value"),
                "type": err.get("type", "validation_error")
            }
            for err in errors
        ]
    }
    
    # Create human-readable message
    if len(errors) == 1:
        err = errors[0]
        field = ".".join(str(loc) for loc in err.get("loc", []))
        message = f"Validation error: {field} - {err.get('msg', 'invalid')}"
    else:
        message = f"Validation failed: {len(errors)} error(s)"
    
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content=error_envelope(
            code=ErrorCodes.VALIDATION_ERROR,
            message=message,
            details=details
        )
    )


async def generic_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Handle uncaught exceptions with contract envelope"""
    logger.error(f"Unhandled exception: {exc}\n{traceback.format_exc()}")
    
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=error_envelope(
            code=ErrorCodes.INTERNAL_ERROR,
            message="An unexpected error occurred",
            details=None
        )
    )


def register_exception_handlers(app):
    """Register all exception handlers with the FastAPI app"""
    from fastapi.exceptions import RequestValidationError
    
    # Custom contract exceptions (highest priority)
    app.add_exception_handler(ContractException, contract_exception_handler)
    
    # Standard HTTP exceptions
    app.add_exception_handler(HTTPException, http_exception_handler)
    
    # Pydantic validation errors
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    
    # Catch-all for unhandled exceptions
    app.add_exception_handler(Exception, generic_exception_handler)
