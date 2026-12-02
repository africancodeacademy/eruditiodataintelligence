(() => {
  const removeBackground = (pixels, width, height) => {
    const data = pixels.data;
    const samples = [];
    let transparent = 0;
    let sampled = 0;
    const step = Math.max(1, Math.floor(Math.max(width, height) / 400));
    const sample = (x, y) => {
      const i = (y * width + x) * 4;
      sampled++;
      if (data[i + 3] < 32) {
        transparent++;
      } else if (data[i + 3] >= 240) {
        samples.push([data[i], data[i + 1], data[i + 2]]);
      }
    };
    for (let x = 0; x < width; x += step) {
      sample(x, 0);
      if (height > 1) sample(x, height - 1);
    }
    for (let y = step; y < height - 1; y += step) {
      sample(0, y);
      if (width > 1) sample(width - 1, y);
    }

    if (transparent < sampled / 2) {
      if (!samples.length) throw new Error('Use an image with a light, plain background or a transparent background.');
      const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
      const background = [0, 1, 2].map(channel => median(samples.map(sample => sample[channel])));
      if ((background[0] + background[1] + background[2]) / 3 < 150) {
        throw new Error('The image background is too dark. Use a dark signature on a light, plain background.');
      }
      const variation = samples.map(sample => Math.max(...sample.map((value, channel) => Math.abs(value - background[channel])))).sort((a, b) => a - b);
      const threshold = Math.max(8, Math.min(35, variation[Math.floor((variation.length - 1) * 0.9)] + 4));
      for (let i = 0; i < data.length; i += 4) {
        const difference = Math.max(background[0] - data[i], background[1] - data[i + 1], background[2] - data[i + 2]);
        const opacity = Math.max(0, Math.min(1, (difference - threshold) / 35));
        if (opacity > 0) {
          for (let channel = 0; channel < 3; channel++) {
            data[i + channel] = Math.max(0, Math.min(255, (data[i + channel] - background[channel] * (1 - opacity)) / opacity));
          }
        }
        data[i + 3] = Math.round(data[i + 3] * opacity);
      }
    }

    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 8) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
    }
    if (right < left) throw new Error('No visible signature found. Choose a darker signature on a light background.');
    return { left, top, width: right - left + 1, height: bottom - top + 1 };
  };
  window.removeSignatureBackground = removeBackground;
})();
