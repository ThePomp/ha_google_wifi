"""Google client-label limits, matching Android's UTF-16 length validation."""

GOOGLE_NAME_MAX_LENGTH = 32


def google_name_length(value):
    """Count UTF-16 units, as Java String.length and HTML maxlength do."""
    return len(value.encode("utf-16-le", errors="surrogatepass")) // 2


def valid_google_name(value):
    return (isinstance(value, str) and 1 <= google_name_length(value) <= GOOGLE_NAME_MAX_LENGTH
            and all(char.isprintable() for char in value))
