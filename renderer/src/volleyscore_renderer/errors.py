class RendererError(Exception):
    """The job cannot go on. The message is shown to the user, so it is in Spanish."""


class ToolTimeout(RendererError):
    """FFmpeg or ffprobe did not finish in time. Whoever called it knows what it was doing, and says so."""


class JobCancelled(Exception):
    """The user has stopped the job."""
