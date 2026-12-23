// Chrome's software WebGL driver on Linux reports MapLibre's pixel reads.
export const mapDriverWarning =
  /^\[\.WebGL-0x[\da-f]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/;
