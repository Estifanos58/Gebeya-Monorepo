# Gebeya 3D — Environment Maps

By default, Gebeya 3D generates a prefiltered studio PMREM environment via Three.js `RoomEnvironment` for crisp metallic and glass reflections with zero external HDR downloads.

To use a custom equirectangular `.hdr` or `.exr` studio lighting map, place it in this directory and load it via `AssetLoaderService`.
