"""A single pressure surface. Axes are UTC time, degrees north, degrees east."""

from datetime import UTC, datetime

import numpy as np


def utc64(value):
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    if isinstance(value, datetime) and value.tzinfo is not None:
        value = value.astimezone(UTC).replace(tzinfo=None)
    return np.datetime64(value, "us")


def _bracket(axis, values):
    # Use the final cell with unit weight at the upper boundary.
    index = np.clip(np.searchsorted(axis, values, side="right") - 1, 0, len(axis) - 2)
    fraction = (values - axis[index]) / (axis[index + 1] - axis[index])
    return index, fraction


class WindField:
    """Rectangular grid of u (east), v (north) in m/s, shape (time, lat, lon)."""

    def __init__(
        self, *, dataset_id, pressure_hpa, data_kind, times, latitude, longitude, u, v
    ):
        if data_kind not in ("synthetic", "historical"):
            raise ValueError("data_kind must be synthetic or historical")
        self.dataset_id = dataset_id
        self.pressure_hpa = float(pressure_hpa)
        self.data_kind = data_kind
        time = np.array([utc64(t) for t in times])
        lat = np.asarray(latitude, dtype=float)
        lon = np.asarray(longitude, dtype=float)
        if any(
            a.ndim != 1 or len(a) < 2 or not np.isfinite(a).all()
            for a in (time, lat, lon)
        ):
            raise ValueError("Each coordinate needs two or more finite 1D values")
        if np.any(abs(lat) > 90):
            raise ValueError("Latitude outside [-90,90]")
        shape = (len(time), len(lat), len(lon))
        if np.shape(u) != shape or np.shape(v) != shape:
            raise ValueError(
                f"u and v must each have shape {shape} (time, latitude, longitude)"
            )
        # Signed and unsigned longitudes may be mixed at Greenwich or the date line.
        # Rotate a regional axis to start after its unused arc.
        lon = lon % 360
        it, iy, ix = (np.argsort(a) for a in (time, lat, lon))
        gaps = np.diff(lon[ix], append=lon[ix[0]] + 360)
        if np.any(gaps <= 0) or np.any(np.diff(lat[iy]) <= 0):
            raise ValueError("Duplicate spatial coordinate")
        spacing = np.diff(time[it]).astype(np.int64)
        if spacing[0] <= 0 or not np.all(spacing == spacing[0]):
            raise ValueError(
                "Wind snapshots need regular spacing without duplicate or missing times"
            )
        self.periodic = bool(np.allclose(gaps, gaps[0]))
        if self.periodic:
            ix = np.append(ix, ix[0])
        else:
            ix = np.roll(ix, -int(gaps.argmax()) - 1)
        self.longitude = lon[ix[0]] + np.r_[0.0, np.cumsum(np.diff(lon[ix]) % 360)]
        self.latitude = lat[iy]
        self.times = time[it]
        self.seconds = (self.times - self.times[0]) / np.timedelta64(1, "s")
        self.values = np.empty(
            (*shape[:2], len(ix), 2),
            dtype=np.result_type(np.asarray(u).dtype, np.asarray(v).dtype, np.float32),
        )
        for component, source in enumerate((u, v)):
            data = np.ma.asarray(source, dtype=self.values.dtype).filled(np.nan)
            self.values[..., component] = data[np.ix_(it, iy, ix)]

    def sample(self, when, lon_deg, lat_deg):
        """Return (..., 2) velocities and a domain mask. In-domain NaNs mean missing wind."""
        x, y = np.broadcast_arrays(
            np.asarray(lon_deg, float), np.asarray(lat_deg, float)
        )
        seconds = (utc64(when) - self.times[0]) / np.timedelta64(1, "s")
        origin = self.longitude[0]
        x = origin + (x - origin) % 360
        # A point a few ulps west of the seam is still on the seam.
        x = np.where(x >= origin + 360 - 1e-11, origin, x)
        inside = (
            (x <= self.longitude[-1] + 1e-11)
            & (y >= self.latitude[0])
            & (y <= self.latitude[-1])
            & (abs(y) < 90)
            & (seconds >= 0)
            & (seconds <= self.seconds[-1])
        )
        out = np.zeros(x.shape + (2,), float)
        if not np.any(inside):
            return np.full_like(out, np.nan), inside
        i, fx = _bracket(self.longitude, np.minimum(x, self.longitude[-1]))
        j, fy = _bracket(self.latitude, y)
        k, ft = _bracket(self.seconds, seconds)
        for z, wz in ((k, 1 - ft), (k + 1, ft)):
            if wz == 0:
                continue
            for row, wy in ((j, 1 - fy), (j + 1, fy)):
                for col, wx in ((i, 1 - fx), (i + 1, fx)):
                    weight = np.asarray(wz * wy * wx)[..., None]
                    # An unused corner can be masked, e.g. on an exact grid line.
                    value = self.values[z, row, col]
                    out += np.where(weight == 0, 0.0, value) * weight
        return np.where(np.asarray(inside)[..., None], out, np.nan), inside
