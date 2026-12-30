import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/pngjs/lib/chunkstream.js
var require_chunkstream = __commonJS({
  "node_modules/pngjs/lib/chunkstream.js"(exports, module) {
    "use strict";
    var util = __require("util");
    var Stream = __require("stream");
    var ChunkStream = module.exports = function() {
      Stream.call(this);
      this._buffers = [];
      this._buffered = 0;
      this._reads = [];
      this._paused = false;
      this._encoding = "utf8";
      this.writable = true;
    };
    util.inherits(ChunkStream, Stream);
    ChunkStream.prototype.read = function(length, callback) {
      this._reads.push({
        length: Math.abs(length),
        // if length < 0 then at most this length
        allowLess: length < 0,
        func: callback
      });
      process.nextTick(
        function() {
          this._process();
          if (this._paused && this._reads && this._reads.length > 0) {
            this._paused = false;
            this.emit("drain");
          }
        }.bind(this)
      );
    };
    ChunkStream.prototype.write = function(data, encoding) {
      if (!this.writable) {
        this.emit("error", new Error("Stream not writable"));
        return false;
      }
      let dataBuffer;
      if (Buffer.isBuffer(data)) {
        dataBuffer = data;
      } else {
        dataBuffer = Buffer.from(data, encoding || this._encoding);
      }
      this._buffers.push(dataBuffer);
      this._buffered += dataBuffer.length;
      this._process();
      if (this._reads && this._reads.length === 0) {
        this._paused = true;
      }
      return this.writable && !this._paused;
    };
    ChunkStream.prototype.end = function(data, encoding) {
      if (data) {
        this.write(data, encoding);
      }
      this.writable = false;
      if (!this._buffers) {
        return;
      }
      if (this._buffers.length === 0) {
        this._end();
      } else {
        this._buffers.push(null);
        this._process();
      }
    };
    ChunkStream.prototype.destroySoon = ChunkStream.prototype.end;
    ChunkStream.prototype._end = function() {
      if (this._reads.length > 0) {
        this.emit("error", new Error("Unexpected end of input"));
      }
      this.destroy();
    };
    ChunkStream.prototype.destroy = function() {
      if (!this._buffers) {
        return;
      }
      this.writable = false;
      this._reads = null;
      this._buffers = null;
      this.emit("close");
    };
    ChunkStream.prototype._processReadAllowingLess = function(read) {
      this._reads.shift();
      let smallerBuf = this._buffers[0];
      if (smallerBuf.length > read.length) {
        this._buffered -= read.length;
        this._buffers[0] = smallerBuf.slice(read.length);
        read.func.call(this, smallerBuf.slice(0, read.length));
      } else {
        this._buffered -= smallerBuf.length;
        this._buffers.shift();
        read.func.call(this, smallerBuf);
      }
    };
    ChunkStream.prototype._processRead = function(read) {
      this._reads.shift();
      let pos = 0;
      let count = 0;
      let data = Buffer.alloc(read.length);
      while (pos < read.length) {
        let buf = this._buffers[count++];
        let len = Math.min(buf.length, read.length - pos);
        buf.copy(data, pos, 0, len);
        pos += len;
        if (len !== buf.length) {
          this._buffers[--count] = buf.slice(len);
        }
      }
      if (count > 0) {
        this._buffers.splice(0, count);
      }
      this._buffered -= read.length;
      read.func.call(this, data);
    };
    ChunkStream.prototype._process = function() {
      try {
        while (this._buffered > 0 && this._reads && this._reads.length > 0) {
          let read = this._reads[0];
          if (read.allowLess) {
            this._processReadAllowingLess(read);
          } else if (this._buffered >= read.length) {
            this._processRead(read);
          } else {
            break;
          }
        }
        if (this._buffers && !this.writable) {
          this._end();
        }
      } catch (ex) {
        this.emit("error", ex);
      }
    };
  }
});

// node_modules/pngjs/lib/interlace.js
var require_interlace = __commonJS({
  "node_modules/pngjs/lib/interlace.js"(exports) {
    "use strict";
    var imagePasses = [
      {
        // pass 1 - 1px
        x: [0],
        y: [0]
      },
      {
        // pass 2 - 1px
        x: [4],
        y: [0]
      },
      {
        // pass 3 - 2px
        x: [0, 4],
        y: [4]
      },
      {
        // pass 4 - 4px
        x: [2, 6],
        y: [0, 4]
      },
      {
        // pass 5 - 8px
        x: [0, 2, 4, 6],
        y: [2, 6]
      },
      {
        // pass 6 - 16px
        x: [1, 3, 5, 7],
        y: [0, 2, 4, 6]
      },
      {
        // pass 7 - 32px
        x: [0, 1, 2, 3, 4, 5, 6, 7],
        y: [1, 3, 5, 7]
      }
    ];
    exports.getImagePasses = function(width, height) {
      let images = [];
      let xLeftOver = width % 8;
      let yLeftOver = height % 8;
      let xRepeats = (width - xLeftOver) / 8;
      let yRepeats = (height - yLeftOver) / 8;
      for (let i = 0; i < imagePasses.length; i++) {
        let pass = imagePasses[i];
        let passWidth = xRepeats * pass.x.length;
        let passHeight = yRepeats * pass.y.length;
        for (let j = 0; j < pass.x.length; j++) {
          if (pass.x[j] < xLeftOver) {
            passWidth++;
          } else {
            break;
          }
        }
        for (let j = 0; j < pass.y.length; j++) {
          if (pass.y[j] < yLeftOver) {
            passHeight++;
          } else {
            break;
          }
        }
        if (passWidth > 0 && passHeight > 0) {
          images.push({ width: passWidth, height: passHeight, index: i });
        }
      }
      return images;
    };
    exports.getInterlaceIterator = function(width) {
      return function(x, y, pass) {
        let outerXLeftOver = x % imagePasses[pass].x.length;
        let outerX = (x - outerXLeftOver) / imagePasses[pass].x.length * 8 + imagePasses[pass].x[outerXLeftOver];
        let outerYLeftOver = y % imagePasses[pass].y.length;
        let outerY = (y - outerYLeftOver) / imagePasses[pass].y.length * 8 + imagePasses[pass].y[outerYLeftOver];
        return outerX * 4 + outerY * width * 4;
      };
    };
  }
});

// node_modules/pngjs/lib/paeth-predictor.js
var require_paeth_predictor = __commonJS({
  "node_modules/pngjs/lib/paeth-predictor.js"(exports, module) {
    "use strict";
    module.exports = function paethPredictor(left, above, upLeft) {
      let paeth = left + above - upLeft;
      let pLeft = Math.abs(paeth - left);
      let pAbove = Math.abs(paeth - above);
      let pUpLeft = Math.abs(paeth - upLeft);
      if (pLeft <= pAbove && pLeft <= pUpLeft) {
        return left;
      }
      if (pAbove <= pUpLeft) {
        return above;
      }
      return upLeft;
    };
  }
});

// node_modules/pngjs/lib/filter-parse.js
var require_filter_parse = __commonJS({
  "node_modules/pngjs/lib/filter-parse.js"(exports, module) {
    "use strict";
    var interlaceUtils = require_interlace();
    var paethPredictor = require_paeth_predictor();
    function getByteWidth(width, bpp, depth) {
      let byteWidth = width * bpp;
      if (depth !== 8) {
        byteWidth = Math.ceil(byteWidth / (8 / depth));
      }
      return byteWidth;
    }
    var Filter = module.exports = function(bitmapInfo, dependencies) {
      let width = bitmapInfo.width;
      let height = bitmapInfo.height;
      let interlace = bitmapInfo.interlace;
      let bpp = bitmapInfo.bpp;
      let depth = bitmapInfo.depth;
      this.read = dependencies.read;
      this.write = dependencies.write;
      this.complete = dependencies.complete;
      this._imageIndex = 0;
      this._images = [];
      if (interlace) {
        let passes = interlaceUtils.getImagePasses(width, height);
        for (let i = 0; i < passes.length; i++) {
          this._images.push({
            byteWidth: getByteWidth(passes[i].width, bpp, depth),
            height: passes[i].height,
            lineIndex: 0
          });
        }
      } else {
        this._images.push({
          byteWidth: getByteWidth(width, bpp, depth),
          height,
          lineIndex: 0
        });
      }
      if (depth === 8) {
        this._xComparison = bpp;
      } else if (depth === 16) {
        this._xComparison = bpp * 2;
      } else {
        this._xComparison = 1;
      }
    };
    Filter.prototype.start = function() {
      this.read(
        this._images[this._imageIndex].byteWidth + 1,
        this._reverseFilterLine.bind(this)
      );
    };
    Filter.prototype._unFilterType1 = function(rawData, unfilteredLine, byteWidth) {
      let xComparison = this._xComparison;
      let xBiggerThan = xComparison - 1;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f1Left = x > xBiggerThan ? unfilteredLine[x - xComparison] : 0;
        unfilteredLine[x] = rawByte + f1Left;
      }
    };
    Filter.prototype._unFilterType2 = function(rawData, unfilteredLine, byteWidth) {
      let lastLine = this._lastLine;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f2Up = lastLine ? lastLine[x] : 0;
        unfilteredLine[x] = rawByte + f2Up;
      }
    };
    Filter.prototype._unFilterType3 = function(rawData, unfilteredLine, byteWidth) {
      let xComparison = this._xComparison;
      let xBiggerThan = xComparison - 1;
      let lastLine = this._lastLine;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f3Up = lastLine ? lastLine[x] : 0;
        let f3Left = x > xBiggerThan ? unfilteredLine[x - xComparison] : 0;
        let f3Add = Math.floor((f3Left + f3Up) / 2);
        unfilteredLine[x] = rawByte + f3Add;
      }
    };
    Filter.prototype._unFilterType4 = function(rawData, unfilteredLine, byteWidth) {
      let xComparison = this._xComparison;
      let xBiggerThan = xComparison - 1;
      let lastLine = this._lastLine;
      for (let x = 0; x < byteWidth; x++) {
        let rawByte = rawData[1 + x];
        let f4Up = lastLine ? lastLine[x] : 0;
        let f4Left = x > xBiggerThan ? unfilteredLine[x - xComparison] : 0;
        let f4UpLeft = x > xBiggerThan && lastLine ? lastLine[x - xComparison] : 0;
        let f4Add = paethPredictor(f4Left, f4Up, f4UpLeft);
        unfilteredLine[x] = rawByte + f4Add;
      }
    };
    Filter.prototype._reverseFilterLine = function(rawData) {
      let filter = rawData[0];
      let unfilteredLine;
      let currentImage = this._images[this._imageIndex];
      let byteWidth = currentImage.byteWidth;
      if (filter === 0) {
        unfilteredLine = rawData.slice(1, byteWidth + 1);
      } else {
        unfilteredLine = Buffer.alloc(byteWidth);
        switch (filter) {
          case 1:
            this._unFilterType1(rawData, unfilteredLine, byteWidth);
            break;
          case 2:
            this._unFilterType2(rawData, unfilteredLine, byteWidth);
            break;
          case 3:
            this._unFilterType3(rawData, unfilteredLine, byteWidth);
            break;
          case 4:
            this._unFilterType4(rawData, unfilteredLine, byteWidth);
            break;
          default:
            throw new Error("Unrecognised filter type - " + filter);
        }
      }
      this.write(unfilteredLine);
      currentImage.lineIndex++;
      if (currentImage.lineIndex >= currentImage.height) {
        this._lastLine = null;
        this._imageIndex++;
        currentImage = this._images[this._imageIndex];
      } else {
        this._lastLine = unfilteredLine;
      }
      if (currentImage) {
        this.read(currentImage.byteWidth + 1, this._reverseFilterLine.bind(this));
      } else {
        this._lastLine = null;
        this.complete();
      }
    };
  }
});

// node_modules/pngjs/lib/filter-parse-async.js
var require_filter_parse_async = __commonJS({
  "node_modules/pngjs/lib/filter-parse-async.js"(exports, module) {
    "use strict";
    var util = __require("util");
    var ChunkStream = require_chunkstream();
    var Filter = require_filter_parse();
    var FilterAsync = module.exports = function(bitmapInfo) {
      ChunkStream.call(this);
      let buffers = [];
      let that = this;
      this._filter = new Filter(bitmapInfo, {
        read: this.read.bind(this),
        write: function(buffer) {
          buffers.push(buffer);
        },
        complete: function() {
          that.emit("complete", Buffer.concat(buffers));
        }
      });
      this._filter.start();
    };
    util.inherits(FilterAsync, ChunkStream);
  }
});

// node_modules/pngjs/lib/constants.js
var require_constants = __commonJS({
  "node_modules/pngjs/lib/constants.js"(exports, module) {
    "use strict";
    module.exports = {
      PNG_SIGNATURE: [137, 80, 78, 71, 13, 10, 26, 10],
      TYPE_IHDR: 1229472850,
      TYPE_IEND: 1229278788,
      TYPE_IDAT: 1229209940,
      TYPE_PLTE: 1347179589,
      TYPE_tRNS: 1951551059,
      // eslint-disable-line camelcase
      TYPE_gAMA: 1732332865,
      // eslint-disable-line camelcase
      // color-type bits
      COLORTYPE_GRAYSCALE: 0,
      COLORTYPE_PALETTE: 1,
      COLORTYPE_COLOR: 2,
      COLORTYPE_ALPHA: 4,
      // e.g. grayscale and alpha
      // color-type combinations
      COLORTYPE_PALETTE_COLOR: 3,
      COLORTYPE_COLOR_ALPHA: 6,
      COLORTYPE_TO_BPP_MAP: {
        0: 1,
        2: 3,
        3: 1,
        4: 2,
        6: 4
      },
      GAMMA_DIVISION: 1e5
    };
  }
});

// node_modules/pngjs/lib/crc.js
var require_crc = __commonJS({
  "node_modules/pngjs/lib/crc.js"(exports, module) {
    "use strict";
    var crcTable = [];
    (function() {
      for (let i = 0; i < 256; i++) {
        let currentCrc = i;
        for (let j = 0; j < 8; j++) {
          if (currentCrc & 1) {
            currentCrc = 3988292384 ^ currentCrc >>> 1;
          } else {
            currentCrc = currentCrc >>> 1;
          }
        }
        crcTable[i] = currentCrc;
      }
    })();
    var CrcCalculator = module.exports = function() {
      this._crc = -1;
    };
    CrcCalculator.prototype.write = function(data) {
      for (let i = 0; i < data.length; i++) {
        this._crc = crcTable[(this._crc ^ data[i]) & 255] ^ this._crc >>> 8;
      }
      return true;
    };
    CrcCalculator.prototype.crc32 = function() {
      return this._crc ^ -1;
    };
    CrcCalculator.crc32 = function(buf) {
      let crc = -1;
      for (let i = 0; i < buf.length; i++) {
        crc = crcTable[(crc ^ buf[i]) & 255] ^ crc >>> 8;
      }
      return crc ^ -1;
    };
  }
});

// node_modules/pngjs/lib/parser.js
var require_parser = __commonJS({
  "node_modules/pngjs/lib/parser.js"(exports, module) {
    "use strict";
    var constants = require_constants();
    var CrcCalculator = require_crc();
    var Parser = module.exports = function(options, dependencies) {
      this._options = options;
      options.checkCRC = options.checkCRC !== false;
      this._hasIHDR = false;
      this._hasIEND = false;
      this._emittedHeadersFinished = false;
      this._palette = [];
      this._colorType = 0;
      this._chunks = {};
      this._chunks[constants.TYPE_IHDR] = this._handleIHDR.bind(this);
      this._chunks[constants.TYPE_IEND] = this._handleIEND.bind(this);
      this._chunks[constants.TYPE_IDAT] = this._handleIDAT.bind(this);
      this._chunks[constants.TYPE_PLTE] = this._handlePLTE.bind(this);
      this._chunks[constants.TYPE_tRNS] = this._handleTRNS.bind(this);
      this._chunks[constants.TYPE_gAMA] = this._handleGAMA.bind(this);
      this.read = dependencies.read;
      this.error = dependencies.error;
      this.metadata = dependencies.metadata;
      this.gamma = dependencies.gamma;
      this.transColor = dependencies.transColor;
      this.palette = dependencies.palette;
      this.parsed = dependencies.parsed;
      this.inflateData = dependencies.inflateData;
      this.finished = dependencies.finished;
      this.simpleTransparency = dependencies.simpleTransparency;
      this.headersFinished = dependencies.headersFinished || function() {
      };
    };
    Parser.prototype.start = function() {
      this.read(constants.PNG_SIGNATURE.length, this._parseSignature.bind(this));
    };
    Parser.prototype._parseSignature = function(data) {
      let signature = constants.PNG_SIGNATURE;
      for (let i = 0; i < signature.length; i++) {
        if (data[i] !== signature[i]) {
          this.error(new Error("Invalid file signature"));
          return;
        }
      }
      this.read(8, this._parseChunkBegin.bind(this));
    };
    Parser.prototype._parseChunkBegin = function(data) {
      let length = data.readUInt32BE(0);
      let type = data.readUInt32BE(4);
      let name = "";
      for (let i = 4; i < 8; i++) {
        name += String.fromCharCode(data[i]);
      }
      let ancillary = Boolean(data[4] & 32);
      if (!this._hasIHDR && type !== constants.TYPE_IHDR) {
        this.error(new Error("Expected IHDR on beggining"));
        return;
      }
      this._crc = new CrcCalculator();
      this._crc.write(Buffer.from(name));
      if (this._chunks[type]) {
        return this._chunks[type](length);
      }
      if (!ancillary) {
        this.error(new Error("Unsupported critical chunk type " + name));
        return;
      }
      this.read(length + 4, this._skipChunk.bind(this));
    };
    Parser.prototype._skipChunk = function() {
      this.read(8, this._parseChunkBegin.bind(this));
    };
    Parser.prototype._handleChunkEnd = function() {
      this.read(4, this._parseChunkEnd.bind(this));
    };
    Parser.prototype._parseChunkEnd = function(data) {
      let fileCrc = data.readInt32BE(0);
      let calcCrc = this._crc.crc32();
      if (this._options.checkCRC && calcCrc !== fileCrc) {
        this.error(new Error("Crc error - " + fileCrc + " - " + calcCrc));
        return;
      }
      if (!this._hasIEND) {
        this.read(8, this._parseChunkBegin.bind(this));
      }
    };
    Parser.prototype._handleIHDR = function(length) {
      this.read(length, this._parseIHDR.bind(this));
    };
    Parser.prototype._parseIHDR = function(data) {
      this._crc.write(data);
      let width = data.readUInt32BE(0);
      let height = data.readUInt32BE(4);
      let depth = data[8];
      let colorType = data[9];
      let compr = data[10];
      let filter = data[11];
      let interlace = data[12];
      if (depth !== 8 && depth !== 4 && depth !== 2 && depth !== 1 && depth !== 16) {
        this.error(new Error("Unsupported bit depth " + depth));
        return;
      }
      if (!(colorType in constants.COLORTYPE_TO_BPP_MAP)) {
        this.error(new Error("Unsupported color type"));
        return;
      }
      if (compr !== 0) {
        this.error(new Error("Unsupported compression method"));
        return;
      }
      if (filter !== 0) {
        this.error(new Error("Unsupported filter method"));
        return;
      }
      if (interlace !== 0 && interlace !== 1) {
        this.error(new Error("Unsupported interlace method"));
        return;
      }
      this._colorType = colorType;
      let bpp = constants.COLORTYPE_TO_BPP_MAP[this._colorType];
      this._hasIHDR = true;
      this.metadata({
        width,
        height,
        depth,
        interlace: Boolean(interlace),
        palette: Boolean(colorType & constants.COLORTYPE_PALETTE),
        color: Boolean(colorType & constants.COLORTYPE_COLOR),
        alpha: Boolean(colorType & constants.COLORTYPE_ALPHA),
        bpp,
        colorType
      });
      this._handleChunkEnd();
    };
    Parser.prototype._handlePLTE = function(length) {
      this.read(length, this._parsePLTE.bind(this));
    };
    Parser.prototype._parsePLTE = function(data) {
      this._crc.write(data);
      let entries = Math.floor(data.length / 3);
      for (let i = 0; i < entries; i++) {
        this._palette.push([data[i * 3], data[i * 3 + 1], data[i * 3 + 2], 255]);
      }
      this.palette(this._palette);
      this._handleChunkEnd();
    };
    Parser.prototype._handleTRNS = function(length) {
      this.simpleTransparency();
      this.read(length, this._parseTRNS.bind(this));
    };
    Parser.prototype._parseTRNS = function(data) {
      this._crc.write(data);
      if (this._colorType === constants.COLORTYPE_PALETTE_COLOR) {
        if (this._palette.length === 0) {
          this.error(new Error("Transparency chunk must be after palette"));
          return;
        }
        if (data.length > this._palette.length) {
          this.error(new Error("More transparent colors than palette size"));
          return;
        }
        for (let i = 0; i < data.length; i++) {
          this._palette[i][3] = data[i];
        }
        this.palette(this._palette);
      }
      if (this._colorType === constants.COLORTYPE_GRAYSCALE) {
        this.transColor([data.readUInt16BE(0)]);
      }
      if (this._colorType === constants.COLORTYPE_COLOR) {
        this.transColor([
          data.readUInt16BE(0),
          data.readUInt16BE(2),
          data.readUInt16BE(4)
        ]);
      }
      this._handleChunkEnd();
    };
    Parser.prototype._handleGAMA = function(length) {
      this.read(length, this._parseGAMA.bind(this));
    };
    Parser.prototype._parseGAMA = function(data) {
      this._crc.write(data);
      this.gamma(data.readUInt32BE(0) / constants.GAMMA_DIVISION);
      this._handleChunkEnd();
    };
    Parser.prototype._handleIDAT = function(length) {
      if (!this._emittedHeadersFinished) {
        this._emittedHeadersFinished = true;
        this.headersFinished();
      }
      this.read(-length, this._parseIDAT.bind(this, length));
    };
    Parser.prototype._parseIDAT = function(length, data) {
      this._crc.write(data);
      if (this._colorType === constants.COLORTYPE_PALETTE_COLOR && this._palette.length === 0) {
        throw new Error("Expected palette not found");
      }
      this.inflateData(data);
      let leftOverLength = length - data.length;
      if (leftOverLength > 0) {
        this._handleIDAT(leftOverLength);
      } else {
        this._handleChunkEnd();
      }
    };
    Parser.prototype._handleIEND = function(length) {
      this.read(length, this._parseIEND.bind(this));
    };
    Parser.prototype._parseIEND = function(data) {
      this._crc.write(data);
      this._hasIEND = true;
      this._handleChunkEnd();
      if (this.finished) {
        this.finished();
      }
    };
  }
});

// node_modules/pngjs/lib/bitmapper.js
var require_bitmapper = __commonJS({
  "node_modules/pngjs/lib/bitmapper.js"(exports) {
    "use strict";
    var interlaceUtils = require_interlace();
    var pixelBppMapper = [
      // 0 - dummy entry
      function() {
      },
      // 1 - L
      // 0: 0, 1: 0, 2: 0, 3: 0xff
      function(pxData, data, pxPos, rawPos) {
        if (rawPos === data.length) {
          throw new Error("Ran out of data");
        }
        let pixel = data[rawPos];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = 255;
      },
      // 2 - LA
      // 0: 0, 1: 0, 2: 0, 3: 1
      function(pxData, data, pxPos, rawPos) {
        if (rawPos + 1 >= data.length) {
          throw new Error("Ran out of data");
        }
        let pixel = data[rawPos];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = data[rawPos + 1];
      },
      // 3 - RGB
      // 0: 0, 1: 1, 2: 2, 3: 0xff
      function(pxData, data, pxPos, rawPos) {
        if (rawPos + 2 >= data.length) {
          throw new Error("Ran out of data");
        }
        pxData[pxPos] = data[rawPos];
        pxData[pxPos + 1] = data[rawPos + 1];
        pxData[pxPos + 2] = data[rawPos + 2];
        pxData[pxPos + 3] = 255;
      },
      // 4 - RGBA
      // 0: 0, 1: 1, 2: 2, 3: 3
      function(pxData, data, pxPos, rawPos) {
        if (rawPos + 3 >= data.length) {
          throw new Error("Ran out of data");
        }
        pxData[pxPos] = data[rawPos];
        pxData[pxPos + 1] = data[rawPos + 1];
        pxData[pxPos + 2] = data[rawPos + 2];
        pxData[pxPos + 3] = data[rawPos + 3];
      }
    ];
    var pixelBppCustomMapper = [
      // 0 - dummy entry
      function() {
      },
      // 1 - L
      // 0: 0, 1: 0, 2: 0, 3: 0xff
      function(pxData, pixelData, pxPos, maxBit) {
        let pixel = pixelData[0];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = maxBit;
      },
      // 2 - LA
      // 0: 0, 1: 0, 2: 0, 3: 1
      function(pxData, pixelData, pxPos) {
        let pixel = pixelData[0];
        pxData[pxPos] = pixel;
        pxData[pxPos + 1] = pixel;
        pxData[pxPos + 2] = pixel;
        pxData[pxPos + 3] = pixelData[1];
      },
      // 3 - RGB
      // 0: 0, 1: 1, 2: 2, 3: 0xff
      function(pxData, pixelData, pxPos, maxBit) {
        pxData[pxPos] = pixelData[0];
        pxData[pxPos + 1] = pixelData[1];
        pxData[pxPos + 2] = pixelData[2];
        pxData[pxPos + 3] = maxBit;
      },
      // 4 - RGBA
      // 0: 0, 1: 1, 2: 2, 3: 3
      function(pxData, pixelData, pxPos) {
        pxData[pxPos] = pixelData[0];
        pxData[pxPos + 1] = pixelData[1];
        pxData[pxPos + 2] = pixelData[2];
        pxData[pxPos + 3] = pixelData[3];
      }
    ];
    function bitRetriever(data, depth) {
      let leftOver = [];
      let i = 0;
      function split() {
        if (i === data.length) {
          throw new Error("Ran out of data");
        }
        let byte = data[i];
        i++;
        let byte8, byte7, byte6, byte5, byte4, byte3, byte2, byte1;
        switch (depth) {
          default:
            throw new Error("unrecognised depth");
          case 16:
            byte2 = data[i];
            i++;
            leftOver.push((byte << 8) + byte2);
            break;
          case 4:
            byte2 = byte & 15;
            byte1 = byte >> 4;
            leftOver.push(byte1, byte2);
            break;
          case 2:
            byte4 = byte & 3;
            byte3 = byte >> 2 & 3;
            byte2 = byte >> 4 & 3;
            byte1 = byte >> 6 & 3;
            leftOver.push(byte1, byte2, byte3, byte4);
            break;
          case 1:
            byte8 = byte & 1;
            byte7 = byte >> 1 & 1;
            byte6 = byte >> 2 & 1;
            byte5 = byte >> 3 & 1;
            byte4 = byte >> 4 & 1;
            byte3 = byte >> 5 & 1;
            byte2 = byte >> 6 & 1;
            byte1 = byte >> 7 & 1;
            leftOver.push(byte1, byte2, byte3, byte4, byte5, byte6, byte7, byte8);
            break;
        }
      }
      return {
        get: function(count) {
          while (leftOver.length < count) {
            split();
          }
          let returner = leftOver.slice(0, count);
          leftOver = leftOver.slice(count);
          return returner;
        },
        resetAfterLine: function() {
          leftOver.length = 0;
        },
        end: function() {
          if (i !== data.length) {
            throw new Error("extra data found");
          }
        }
      };
    }
    function mapImage8Bit(image, pxData, getPxPos, bpp, data, rawPos) {
      let imageWidth = image.width;
      let imageHeight = image.height;
      let imagePass = image.index;
      for (let y = 0; y < imageHeight; y++) {
        for (let x = 0; x < imageWidth; x++) {
          let pxPos = getPxPos(x, y, imagePass);
          pixelBppMapper[bpp](pxData, data, pxPos, rawPos);
          rawPos += bpp;
        }
      }
      return rawPos;
    }
    function mapImageCustomBit(image, pxData, getPxPos, bpp, bits, maxBit) {
      let imageWidth = image.width;
      let imageHeight = image.height;
      let imagePass = image.index;
      for (let y = 0; y < imageHeight; y++) {
        for (let x = 0; x < imageWidth; x++) {
          let pixelData = bits.get(bpp);
          let pxPos = getPxPos(x, y, imagePass);
          pixelBppCustomMapper[bpp](pxData, pixelData, pxPos, maxBit);
        }
        bits.resetAfterLine();
      }
    }
    exports.dataToBitMap = function(data, bitmapInfo) {
      let width = bitmapInfo.width;
      let height = bitmapInfo.height;
      let depth = bitmapInfo.depth;
      let bpp = bitmapInfo.bpp;
      let interlace = bitmapInfo.interlace;
      let bits;
      if (depth !== 8) {
        bits = bitRetriever(data, depth);
      }
      let pxData;
      if (depth <= 8) {
        pxData = Buffer.alloc(width * height * 4);
      } else {
        pxData = new Uint16Array(width * height * 4);
      }
      let maxBit = Math.pow(2, depth) - 1;
      let rawPos = 0;
      let images;
      let getPxPos;
      if (interlace) {
        images = interlaceUtils.getImagePasses(width, height);
        getPxPos = interlaceUtils.getInterlaceIterator(width, height);
      } else {
        let nonInterlacedPxPos = 0;
        getPxPos = function() {
          let returner = nonInterlacedPxPos;
          nonInterlacedPxPos += 4;
          return returner;
        };
        images = [{ width, height }];
      }
      for (let imageIndex = 0; imageIndex < images.length; imageIndex++) {
        if (depth === 8) {
          rawPos = mapImage8Bit(
            images[imageIndex],
            pxData,
            getPxPos,
            bpp,
            data,
            rawPos
          );
        } else {
          mapImageCustomBit(
            images[imageIndex],
            pxData,
            getPxPos,
            bpp,
            bits,
            maxBit
          );
        }
      }
      if (depth === 8) {
        if (rawPos !== data.length) {
          throw new Error("extra data found");
        }
      } else {
        bits.end();
      }
      return pxData;
    };
  }
});

// node_modules/pngjs/lib/format-normaliser.js
var require_format_normaliser = __commonJS({
  "node_modules/pngjs/lib/format-normaliser.js"(exports, module) {
    "use strict";
    function dePalette(indata, outdata, width, height, palette) {
      let pxPos = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let color = palette[indata[pxPos]];
          if (!color) {
            throw new Error("index " + indata[pxPos] + " not in palette");
          }
          for (let i = 0; i < 4; i++) {
            outdata[pxPos + i] = color[i];
          }
          pxPos += 4;
        }
      }
    }
    function replaceTransparentColor(indata, outdata, width, height, transColor) {
      let pxPos = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let makeTrans = false;
          if (transColor.length === 1) {
            if (transColor[0] === indata[pxPos]) {
              makeTrans = true;
            }
          } else if (transColor[0] === indata[pxPos] && transColor[1] === indata[pxPos + 1] && transColor[2] === indata[pxPos + 2]) {
            makeTrans = true;
          }
          if (makeTrans) {
            for (let i = 0; i < 4; i++) {
              outdata[pxPos + i] = 0;
            }
          }
          pxPos += 4;
        }
      }
    }
    function scaleDepth(indata, outdata, width, height, depth) {
      let maxOutSample = 255;
      let maxInSample = Math.pow(2, depth) - 1;
      let pxPos = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          for (let i = 0; i < 4; i++) {
            outdata[pxPos + i] = Math.floor(
              indata[pxPos + i] * maxOutSample / maxInSample + 0.5
            );
          }
          pxPos += 4;
        }
      }
    }
    module.exports = function(indata, imageData, skipRescale = false) {
      let depth = imageData.depth;
      let width = imageData.width;
      let height = imageData.height;
      let colorType = imageData.colorType;
      let transColor = imageData.transColor;
      let palette = imageData.palette;
      let outdata = indata;
      if (colorType === 3) {
        dePalette(indata, outdata, width, height, palette);
      } else {
        if (transColor) {
          replaceTransparentColor(indata, outdata, width, height, transColor);
        }
        if (depth !== 8 && !skipRescale) {
          if (depth === 16) {
            outdata = Buffer.alloc(width * height * 4);
          }
          scaleDepth(indata, outdata, width, height, depth);
        }
      }
      return outdata;
    };
  }
});

// node_modules/pngjs/lib/parser-async.js
var require_parser_async = __commonJS({
  "node_modules/pngjs/lib/parser-async.js"(exports, module) {
    "use strict";
    var util = __require("util");
    var zlib = __require("zlib");
    var ChunkStream = require_chunkstream();
    var FilterAsync = require_filter_parse_async();
    var Parser = require_parser();
    var bitmapper = require_bitmapper();
    var formatNormaliser = require_format_normaliser();
    var ParserAsync = module.exports = function(options) {
      ChunkStream.call(this);
      this._parser = new Parser(options, {
        read: this.read.bind(this),
        error: this._handleError.bind(this),
        metadata: this._handleMetaData.bind(this),
        gamma: this.emit.bind(this, "gamma"),
        palette: this._handlePalette.bind(this),
        transColor: this._handleTransColor.bind(this),
        finished: this._finished.bind(this),
        inflateData: this._inflateData.bind(this),
        simpleTransparency: this._simpleTransparency.bind(this),
        headersFinished: this._headersFinished.bind(this)
      });
      this._options = options;
      this.writable = true;
      this._parser.start();
    };
    util.inherits(ParserAsync, ChunkStream);
    ParserAsync.prototype._handleError = function(err) {
      this.emit("error", err);
      this.writable = false;
      this.destroy();
      if (this._inflate && this._inflate.destroy) {
        this._inflate.destroy();
      }
      if (this._filter) {
        this._filter.destroy();
        this._filter.on("error", function() {
        });
      }
      this.errord = true;
    };
    ParserAsync.prototype._inflateData = function(data) {
      if (!this._inflate) {
        if (this._bitmapInfo.interlace) {
          this._inflate = zlib.createInflate();
          this._inflate.on("error", this.emit.bind(this, "error"));
          this._filter.on("complete", this._complete.bind(this));
          this._inflate.pipe(this._filter);
        } else {
          let rowSize = (this._bitmapInfo.width * this._bitmapInfo.bpp * this._bitmapInfo.depth + 7 >> 3) + 1;
          let imageSize = rowSize * this._bitmapInfo.height;
          let chunkSize = Math.max(imageSize, zlib.Z_MIN_CHUNK);
          this._inflate = zlib.createInflate({ chunkSize });
          let leftToInflate = imageSize;
          let emitError = this.emit.bind(this, "error");
          this._inflate.on("error", function(err) {
            if (!leftToInflate) {
              return;
            }
            emitError(err);
          });
          this._filter.on("complete", this._complete.bind(this));
          let filterWrite = this._filter.write.bind(this._filter);
          this._inflate.on("data", function(chunk) {
            if (!leftToInflate) {
              return;
            }
            if (chunk.length > leftToInflate) {
              chunk = chunk.slice(0, leftToInflate);
            }
            leftToInflate -= chunk.length;
            filterWrite(chunk);
          });
          this._inflate.on("end", this._filter.end.bind(this._filter));
        }
      }
      this._inflate.write(data);
    };
    ParserAsync.prototype._handleMetaData = function(metaData) {
      this._metaData = metaData;
      this._bitmapInfo = Object.create(metaData);
      this._filter = new FilterAsync(this._bitmapInfo);
    };
    ParserAsync.prototype._handleTransColor = function(transColor) {
      this._bitmapInfo.transColor = transColor;
    };
    ParserAsync.prototype._handlePalette = function(palette) {
      this._bitmapInfo.palette = palette;
    };
    ParserAsync.prototype._simpleTransparency = function() {
      this._metaData.alpha = true;
    };
    ParserAsync.prototype._headersFinished = function() {
      this.emit("metadata", this._metaData);
    };
    ParserAsync.prototype._finished = function() {
      if (this.errord) {
        return;
      }
      if (!this._inflate) {
        this.emit("error", "No Inflate block");
      } else {
        this._inflate.end();
      }
    };
    ParserAsync.prototype._complete = function(filteredData) {
      if (this.errord) {
        return;
      }
      let normalisedBitmapData;
      try {
        let bitmapData = bitmapper.dataToBitMap(filteredData, this._bitmapInfo);
        normalisedBitmapData = formatNormaliser(
          bitmapData,
          this._bitmapInfo,
          this._options.skipRescale
        );
        bitmapData = null;
      } catch (ex) {
        this._handleError(ex);
        return;
      }
      this.emit("parsed", normalisedBitmapData);
    };
  }
});

// node_modules/pngjs/lib/bitpacker.js
var require_bitpacker = __commonJS({
  "node_modules/pngjs/lib/bitpacker.js"(exports, module) {
    "use strict";
    var constants = require_constants();
    module.exports = function(dataIn, width, height, options) {
      let outHasAlpha = [constants.COLORTYPE_COLOR_ALPHA, constants.COLORTYPE_ALPHA].indexOf(
        options.colorType
      ) !== -1;
      if (options.colorType === options.inputColorType) {
        let bigEndian = (function() {
          let buffer = new ArrayBuffer(2);
          new DataView(buffer).setInt16(
            0,
            256,
            true
            /* littleEndian */
          );
          return new Int16Array(buffer)[0] !== 256;
        })();
        if (options.bitDepth === 8 || options.bitDepth === 16 && bigEndian) {
          return dataIn;
        }
      }
      let data = options.bitDepth !== 16 ? dataIn : new Uint16Array(dataIn.buffer);
      let maxValue = 255;
      let inBpp = constants.COLORTYPE_TO_BPP_MAP[options.inputColorType];
      if (inBpp === 4 && !options.inputHasAlpha) {
        inBpp = 3;
      }
      let outBpp = constants.COLORTYPE_TO_BPP_MAP[options.colorType];
      if (options.bitDepth === 16) {
        maxValue = 65535;
        outBpp *= 2;
      }
      let outData = Buffer.alloc(width * height * outBpp);
      let inIndex = 0;
      let outIndex = 0;
      let bgColor = options.bgColor || {};
      if (bgColor.red === void 0) {
        bgColor.red = maxValue;
      }
      if (bgColor.green === void 0) {
        bgColor.green = maxValue;
      }
      if (bgColor.blue === void 0) {
        bgColor.blue = maxValue;
      }
      function getRGBA() {
        let red;
        let green;
        let blue;
        let alpha = maxValue;
        switch (options.inputColorType) {
          case constants.COLORTYPE_COLOR_ALPHA:
            alpha = data[inIndex + 3];
            red = data[inIndex];
            green = data[inIndex + 1];
            blue = data[inIndex + 2];
            break;
          case constants.COLORTYPE_COLOR:
            red = data[inIndex];
            green = data[inIndex + 1];
            blue = data[inIndex + 2];
            break;
          case constants.COLORTYPE_ALPHA:
            alpha = data[inIndex + 1];
            red = data[inIndex];
            green = red;
            blue = red;
            break;
          case constants.COLORTYPE_GRAYSCALE:
            red = data[inIndex];
            green = red;
            blue = red;
            break;
          default:
            throw new Error(
              "input color type:" + options.inputColorType + " is not supported at present"
            );
        }
        if (options.inputHasAlpha) {
          if (!outHasAlpha) {
            alpha /= maxValue;
            red = Math.min(
              Math.max(Math.round((1 - alpha) * bgColor.red + alpha * red), 0),
              maxValue
            );
            green = Math.min(
              Math.max(Math.round((1 - alpha) * bgColor.green + alpha * green), 0),
              maxValue
            );
            blue = Math.min(
              Math.max(Math.round((1 - alpha) * bgColor.blue + alpha * blue), 0),
              maxValue
            );
          }
        }
        return { red, green, blue, alpha };
      }
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let rgba = getRGBA(data, inIndex);
          switch (options.colorType) {
            case constants.COLORTYPE_COLOR_ALPHA:
            case constants.COLORTYPE_COLOR:
              if (options.bitDepth === 8) {
                outData[outIndex] = rgba.red;
                outData[outIndex + 1] = rgba.green;
                outData[outIndex + 2] = rgba.blue;
                if (outHasAlpha) {
                  outData[outIndex + 3] = rgba.alpha;
                }
              } else {
                outData.writeUInt16BE(rgba.red, outIndex);
                outData.writeUInt16BE(rgba.green, outIndex + 2);
                outData.writeUInt16BE(rgba.blue, outIndex + 4);
                if (outHasAlpha) {
                  outData.writeUInt16BE(rgba.alpha, outIndex + 6);
                }
              }
              break;
            case constants.COLORTYPE_ALPHA:
            case constants.COLORTYPE_GRAYSCALE: {
              let grayscale = (rgba.red + rgba.green + rgba.blue) / 3;
              if (options.bitDepth === 8) {
                outData[outIndex] = grayscale;
                if (outHasAlpha) {
                  outData[outIndex + 1] = rgba.alpha;
                }
              } else {
                outData.writeUInt16BE(grayscale, outIndex);
                if (outHasAlpha) {
                  outData.writeUInt16BE(rgba.alpha, outIndex + 2);
                }
              }
              break;
            }
            default:
              throw new Error("unrecognised color Type " + options.colorType);
          }
          inIndex += inBpp;
          outIndex += outBpp;
        }
      }
      return outData;
    };
  }
});

// node_modules/pngjs/lib/filter-pack.js
var require_filter_pack = __commonJS({
  "node_modules/pngjs/lib/filter-pack.js"(exports, module) {
    "use strict";
    var paethPredictor = require_paeth_predictor();
    function filterNone(pxData, pxPos, byteWidth, rawData, rawPos) {
      for (let x = 0; x < byteWidth; x++) {
        rawData[rawPos + x] = pxData[pxPos + x];
      }
    }
    function filterSumNone(pxData, pxPos, byteWidth) {
      let sum = 0;
      let length = pxPos + byteWidth;
      for (let i = pxPos; i < length; i++) {
        sum += Math.abs(pxData[i]);
      }
      return sum;
    }
    function filterSub(pxData, pxPos, byteWidth, rawData, rawPos, bpp) {
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let val = pxData[pxPos + x] - left;
        rawData[rawPos + x] = val;
      }
    }
    function filterSumSub(pxData, pxPos, byteWidth, bpp) {
      let sum = 0;
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let val = pxData[pxPos + x] - left;
        sum += Math.abs(val);
      }
      return sum;
    }
    function filterUp(pxData, pxPos, byteWidth, rawData, rawPos) {
      for (let x = 0; x < byteWidth; x++) {
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let val = pxData[pxPos + x] - up;
        rawData[rawPos + x] = val;
      }
    }
    function filterSumUp(pxData, pxPos, byteWidth) {
      let sum = 0;
      let length = pxPos + byteWidth;
      for (let x = pxPos; x < length; x++) {
        let up = pxPos > 0 ? pxData[x - byteWidth] : 0;
        let val = pxData[x] - up;
        sum += Math.abs(val);
      }
      return sum;
    }
    function filterAvg(pxData, pxPos, byteWidth, rawData, rawPos, bpp) {
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let val = pxData[pxPos + x] - (left + up >> 1);
        rawData[rawPos + x] = val;
      }
    }
    function filterSumAvg(pxData, pxPos, byteWidth, bpp) {
      let sum = 0;
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let val = pxData[pxPos + x] - (left + up >> 1);
        sum += Math.abs(val);
      }
      return sum;
    }
    function filterPaeth(pxData, pxPos, byteWidth, rawData, rawPos, bpp) {
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let upleft = pxPos > 0 && x >= bpp ? pxData[pxPos + x - (byteWidth + bpp)] : 0;
        let val = pxData[pxPos + x] - paethPredictor(left, up, upleft);
        rawData[rawPos + x] = val;
      }
    }
    function filterSumPaeth(pxData, pxPos, byteWidth, bpp) {
      let sum = 0;
      for (let x = 0; x < byteWidth; x++) {
        let left = x >= bpp ? pxData[pxPos + x - bpp] : 0;
        let up = pxPos > 0 ? pxData[pxPos + x - byteWidth] : 0;
        let upleft = pxPos > 0 && x >= bpp ? pxData[pxPos + x - (byteWidth + bpp)] : 0;
        let val = pxData[pxPos + x] - paethPredictor(left, up, upleft);
        sum += Math.abs(val);
      }
      return sum;
    }
    var filters = {
      0: filterNone,
      1: filterSub,
      2: filterUp,
      3: filterAvg,
      4: filterPaeth
    };
    var filterSums = {
      0: filterSumNone,
      1: filterSumSub,
      2: filterSumUp,
      3: filterSumAvg,
      4: filterSumPaeth
    };
    module.exports = function(pxData, width, height, options, bpp) {
      let filterTypes;
      if (!("filterType" in options) || options.filterType === -1) {
        filterTypes = [0, 1, 2, 3, 4];
      } else if (typeof options.filterType === "number") {
        filterTypes = [options.filterType];
      } else {
        throw new Error("unrecognised filter types");
      }
      if (options.bitDepth === 16) {
        bpp *= 2;
      }
      let byteWidth = width * bpp;
      let rawPos = 0;
      let pxPos = 0;
      let rawData = Buffer.alloc((byteWidth + 1) * height);
      let sel = filterTypes[0];
      for (let y = 0; y < height; y++) {
        if (filterTypes.length > 1) {
          let min = Infinity;
          for (let i = 0; i < filterTypes.length; i++) {
            let sum = filterSums[filterTypes[i]](pxData, pxPos, byteWidth, bpp);
            if (sum < min) {
              sel = filterTypes[i];
              min = sum;
            }
          }
        }
        rawData[rawPos] = sel;
        rawPos++;
        filters[sel](pxData, pxPos, byteWidth, rawData, rawPos, bpp);
        rawPos += byteWidth;
        pxPos += byteWidth;
      }
      return rawData;
    };
  }
});

// node_modules/pngjs/lib/packer.js
var require_packer = __commonJS({
  "node_modules/pngjs/lib/packer.js"(exports, module) {
    "use strict";
    var constants = require_constants();
    var CrcStream = require_crc();
    var bitPacker = require_bitpacker();
    var filter = require_filter_pack();
    var zlib = __require("zlib");
    var Packer = module.exports = function(options) {
      this._options = options;
      options.deflateChunkSize = options.deflateChunkSize || 32 * 1024;
      options.deflateLevel = options.deflateLevel != null ? options.deflateLevel : 9;
      options.deflateStrategy = options.deflateStrategy != null ? options.deflateStrategy : 3;
      options.inputHasAlpha = options.inputHasAlpha != null ? options.inputHasAlpha : true;
      options.deflateFactory = options.deflateFactory || zlib.createDeflate;
      options.bitDepth = options.bitDepth || 8;
      options.colorType = typeof options.colorType === "number" ? options.colorType : constants.COLORTYPE_COLOR_ALPHA;
      options.inputColorType = typeof options.inputColorType === "number" ? options.inputColorType : constants.COLORTYPE_COLOR_ALPHA;
      if ([
        constants.COLORTYPE_GRAYSCALE,
        constants.COLORTYPE_COLOR,
        constants.COLORTYPE_COLOR_ALPHA,
        constants.COLORTYPE_ALPHA
      ].indexOf(options.colorType) === -1) {
        throw new Error(
          "option color type:" + options.colorType + " is not supported at present"
        );
      }
      if ([
        constants.COLORTYPE_GRAYSCALE,
        constants.COLORTYPE_COLOR,
        constants.COLORTYPE_COLOR_ALPHA,
        constants.COLORTYPE_ALPHA
      ].indexOf(options.inputColorType) === -1) {
        throw new Error(
          "option input color type:" + options.inputColorType + " is not supported at present"
        );
      }
      if (options.bitDepth !== 8 && options.bitDepth !== 16) {
        throw new Error(
          "option bit depth:" + options.bitDepth + " is not supported at present"
        );
      }
    };
    Packer.prototype.getDeflateOptions = function() {
      return {
        chunkSize: this._options.deflateChunkSize,
        level: this._options.deflateLevel,
        strategy: this._options.deflateStrategy
      };
    };
    Packer.prototype.createDeflate = function() {
      return this._options.deflateFactory(this.getDeflateOptions());
    };
    Packer.prototype.filterData = function(data, width, height) {
      let packedData = bitPacker(data, width, height, this._options);
      let bpp = constants.COLORTYPE_TO_BPP_MAP[this._options.colorType];
      let filteredData = filter(packedData, width, height, this._options, bpp);
      return filteredData;
    };
    Packer.prototype._packChunk = function(type, data) {
      let len = data ? data.length : 0;
      let buf = Buffer.alloc(len + 12);
      buf.writeUInt32BE(len, 0);
      buf.writeUInt32BE(type, 4);
      if (data) {
        data.copy(buf, 8);
      }
      buf.writeInt32BE(
        CrcStream.crc32(buf.slice(4, buf.length - 4)),
        buf.length - 4
      );
      return buf;
    };
    Packer.prototype.packGAMA = function(gamma) {
      let buf = Buffer.alloc(4);
      buf.writeUInt32BE(Math.floor(gamma * constants.GAMMA_DIVISION), 0);
      return this._packChunk(constants.TYPE_gAMA, buf);
    };
    Packer.prototype.packIHDR = function(width, height) {
      let buf = Buffer.alloc(13);
      buf.writeUInt32BE(width, 0);
      buf.writeUInt32BE(height, 4);
      buf[8] = this._options.bitDepth;
      buf[9] = this._options.colorType;
      buf[10] = 0;
      buf[11] = 0;
      buf[12] = 0;
      return this._packChunk(constants.TYPE_IHDR, buf);
    };
    Packer.prototype.packIDAT = function(data) {
      return this._packChunk(constants.TYPE_IDAT, data);
    };
    Packer.prototype.packIEND = function() {
      return this._packChunk(constants.TYPE_IEND, null);
    };
  }
});

// node_modules/pngjs/lib/packer-async.js
var require_packer_async = __commonJS({
  "node_modules/pngjs/lib/packer-async.js"(exports, module) {
    "use strict";
    var util = __require("util");
    var Stream = __require("stream");
    var constants = require_constants();
    var Packer = require_packer();
    var PackerAsync = module.exports = function(opt) {
      Stream.call(this);
      let options = opt || {};
      this._packer = new Packer(options);
      this._deflate = this._packer.createDeflate();
      this.readable = true;
    };
    util.inherits(PackerAsync, Stream);
    PackerAsync.prototype.pack = function(data, width, height, gamma) {
      this.emit("data", Buffer.from(constants.PNG_SIGNATURE));
      this.emit("data", this._packer.packIHDR(width, height));
      if (gamma) {
        this.emit("data", this._packer.packGAMA(gamma));
      }
      let filteredData = this._packer.filterData(data, width, height);
      this._deflate.on("error", this.emit.bind(this, "error"));
      this._deflate.on(
        "data",
        function(compressedData) {
          this.emit("data", this._packer.packIDAT(compressedData));
        }.bind(this)
      );
      this._deflate.on(
        "end",
        function() {
          this.emit("data", this._packer.packIEND());
          this.emit("end");
        }.bind(this)
      );
      this._deflate.end(filteredData);
    };
  }
});

// node_modules/pngjs/lib/sync-inflate.js
var require_sync_inflate = __commonJS({
  "node_modules/pngjs/lib/sync-inflate.js"(exports, module) {
    "use strict";
    var assert = __require("assert").ok;
    var zlib = __require("zlib");
    var util = __require("util");
    var kMaxLength = __require("buffer").kMaxLength;
    function Inflate(opts) {
      if (!(this instanceof Inflate)) {
        return new Inflate(opts);
      }
      if (opts && opts.chunkSize < zlib.Z_MIN_CHUNK) {
        opts.chunkSize = zlib.Z_MIN_CHUNK;
      }
      zlib.Inflate.call(this, opts);
      this._offset = this._offset === void 0 ? this._outOffset : this._offset;
      this._buffer = this._buffer || this._outBuffer;
      if (opts && opts.maxLength != null) {
        this._maxLength = opts.maxLength;
      }
    }
    function createInflate(opts) {
      return new Inflate(opts);
    }
    function _close(engine, callback) {
      if (callback) {
        process.nextTick(callback);
      }
      if (!engine._handle) {
        return;
      }
      engine._handle.close();
      engine._handle = null;
    }
    Inflate.prototype._processChunk = function(chunk, flushFlag, asyncCb) {
      if (typeof asyncCb === "function") {
        return zlib.Inflate._processChunk.call(this, chunk, flushFlag, asyncCb);
      }
      let self = this;
      let availInBefore = chunk && chunk.length;
      let availOutBefore = this._chunkSize - this._offset;
      let leftToInflate = this._maxLength;
      let inOff = 0;
      let buffers = [];
      let nread = 0;
      let error;
      this.on("error", function(err) {
        error = err;
      });
      function handleChunk(availInAfter, availOutAfter) {
        if (self._hadError) {
          return;
        }
        let have = availOutBefore - availOutAfter;
        assert(have >= 0, "have should not go down");
        if (have > 0) {
          let out = self._buffer.slice(self._offset, self._offset + have);
          self._offset += have;
          if (out.length > leftToInflate) {
            out = out.slice(0, leftToInflate);
          }
          buffers.push(out);
          nread += out.length;
          leftToInflate -= out.length;
          if (leftToInflate === 0) {
            return false;
          }
        }
        if (availOutAfter === 0 || self._offset >= self._chunkSize) {
          availOutBefore = self._chunkSize;
          self._offset = 0;
          self._buffer = Buffer.allocUnsafe(self._chunkSize);
        }
        if (availOutAfter === 0) {
          inOff += availInBefore - availInAfter;
          availInBefore = availInAfter;
          return true;
        }
        return false;
      }
      assert(this._handle, "zlib binding closed");
      let res;
      do {
        res = this._handle.writeSync(
          flushFlag,
          chunk,
          // in
          inOff,
          // in_off
          availInBefore,
          // in_len
          this._buffer,
          // out
          this._offset,
          //out_off
          availOutBefore
        );
        res = res || this._writeState;
      } while (!this._hadError && handleChunk(res[0], res[1]));
      if (this._hadError) {
        throw error;
      }
      if (nread >= kMaxLength) {
        _close(this);
        throw new RangeError(
          "Cannot create final Buffer. It would be larger than 0x" + kMaxLength.toString(16) + " bytes"
        );
      }
      let buf = Buffer.concat(buffers, nread);
      _close(this);
      return buf;
    };
    util.inherits(Inflate, zlib.Inflate);
    function zlibBufferSync(engine, buffer) {
      if (typeof buffer === "string") {
        buffer = Buffer.from(buffer);
      }
      if (!(buffer instanceof Buffer)) {
        throw new TypeError("Not a string or buffer");
      }
      let flushFlag = engine._finishFlushFlag;
      if (flushFlag == null) {
        flushFlag = zlib.Z_FINISH;
      }
      return engine._processChunk(buffer, flushFlag);
    }
    function inflateSync(buffer, opts) {
      return zlibBufferSync(new Inflate(opts), buffer);
    }
    module.exports = exports = inflateSync;
    exports.Inflate = Inflate;
    exports.createInflate = createInflate;
    exports.inflateSync = inflateSync;
  }
});

// node_modules/pngjs/lib/sync-reader.js
var require_sync_reader = __commonJS({
  "node_modules/pngjs/lib/sync-reader.js"(exports, module) {
    "use strict";
    var SyncReader = module.exports = function(buffer) {
      this._buffer = buffer;
      this._reads = [];
    };
    SyncReader.prototype.read = function(length, callback) {
      this._reads.push({
        length: Math.abs(length),
        // if length < 0 then at most this length
        allowLess: length < 0,
        func: callback
      });
    };
    SyncReader.prototype.process = function() {
      while (this._reads.length > 0 && this._buffer.length) {
        let read = this._reads[0];
        if (this._buffer.length && (this._buffer.length >= read.length || read.allowLess)) {
          this._reads.shift();
          let buf = this._buffer;
          this._buffer = buf.slice(read.length);
          read.func.call(this, buf.slice(0, read.length));
        } else {
          break;
        }
      }
      if (this._reads.length > 0) {
        throw new Error("There are some read requests waitng on finished stream");
      }
      if (this._buffer.length > 0) {
        throw new Error("unrecognised content at end of stream");
      }
    };
  }
});

// node_modules/pngjs/lib/filter-parse-sync.js
var require_filter_parse_sync = __commonJS({
  "node_modules/pngjs/lib/filter-parse-sync.js"(exports) {
    "use strict";
    var SyncReader = require_sync_reader();
    var Filter = require_filter_parse();
    exports.process = function(inBuffer, bitmapInfo) {
      let outBuffers = [];
      let reader = new SyncReader(inBuffer);
      let filter = new Filter(bitmapInfo, {
        read: reader.read.bind(reader),
        write: function(bufferPart) {
          outBuffers.push(bufferPart);
        },
        complete: function() {
        }
      });
      filter.start();
      reader.process();
      return Buffer.concat(outBuffers);
    };
  }
});

// node_modules/pngjs/lib/parser-sync.js
var require_parser_sync = __commonJS({
  "node_modules/pngjs/lib/parser-sync.js"(exports, module) {
    "use strict";
    var hasSyncZlib = true;
    var zlib = __require("zlib");
    var inflateSync = require_sync_inflate();
    if (!zlib.deflateSync) {
      hasSyncZlib = false;
    }
    var SyncReader = require_sync_reader();
    var FilterSync = require_filter_parse_sync();
    var Parser = require_parser();
    var bitmapper = require_bitmapper();
    var formatNormaliser = require_format_normaliser();
    module.exports = function(buffer, options) {
      if (!hasSyncZlib) {
        throw new Error(
          "To use the sync capability of this library in old node versions, please pin pngjs to v2.3.0"
        );
      }
      let err;
      function handleError(_err_) {
        err = _err_;
      }
      let metaData;
      function handleMetaData(_metaData_) {
        metaData = _metaData_;
      }
      function handleTransColor(transColor) {
        metaData.transColor = transColor;
      }
      function handlePalette(palette) {
        metaData.palette = palette;
      }
      function handleSimpleTransparency() {
        metaData.alpha = true;
      }
      let gamma;
      function handleGamma(_gamma_) {
        gamma = _gamma_;
      }
      let inflateDataList = [];
      function handleInflateData(inflatedData2) {
        inflateDataList.push(inflatedData2);
      }
      let reader = new SyncReader(buffer);
      let parser = new Parser(options, {
        read: reader.read.bind(reader),
        error: handleError,
        metadata: handleMetaData,
        gamma: handleGamma,
        palette: handlePalette,
        transColor: handleTransColor,
        inflateData: handleInflateData,
        simpleTransparency: handleSimpleTransparency
      });
      parser.start();
      reader.process();
      if (err) {
        throw err;
      }
      let inflateData = Buffer.concat(inflateDataList);
      inflateDataList.length = 0;
      let inflatedData;
      if (metaData.interlace) {
        inflatedData = zlib.inflateSync(inflateData);
      } else {
        let rowSize = (metaData.width * metaData.bpp * metaData.depth + 7 >> 3) + 1;
        let imageSize = rowSize * metaData.height;
        inflatedData = inflateSync(inflateData, {
          chunkSize: imageSize,
          maxLength: imageSize
        });
      }
      inflateData = null;
      if (!inflatedData || !inflatedData.length) {
        throw new Error("bad png - invalid inflate data response");
      }
      let unfilteredData = FilterSync.process(inflatedData, metaData);
      inflateData = null;
      let bitmapData = bitmapper.dataToBitMap(unfilteredData, metaData);
      unfilteredData = null;
      let normalisedBitmapData = formatNormaliser(
        bitmapData,
        metaData,
        options.skipRescale
      );
      metaData.data = normalisedBitmapData;
      metaData.gamma = gamma || 0;
      return metaData;
    };
  }
});

// node_modules/pngjs/lib/packer-sync.js
var require_packer_sync = __commonJS({
  "node_modules/pngjs/lib/packer-sync.js"(exports, module) {
    "use strict";
    var hasSyncZlib = true;
    var zlib = __require("zlib");
    if (!zlib.deflateSync) {
      hasSyncZlib = false;
    }
    var constants = require_constants();
    var Packer = require_packer();
    module.exports = function(metaData, opt) {
      if (!hasSyncZlib) {
        throw new Error(
          "To use the sync capability of this library in old node versions, please pin pngjs to v2.3.0"
        );
      }
      let options = opt || {};
      let packer = new Packer(options);
      let chunks = [];
      chunks.push(Buffer.from(constants.PNG_SIGNATURE));
      chunks.push(packer.packIHDR(metaData.width, metaData.height));
      if (metaData.gamma) {
        chunks.push(packer.packGAMA(metaData.gamma));
      }
      let filteredData = packer.filterData(
        metaData.data,
        metaData.width,
        metaData.height
      );
      let compressedData = zlib.deflateSync(
        filteredData,
        packer.getDeflateOptions()
      );
      filteredData = null;
      if (!compressedData || !compressedData.length) {
        throw new Error("bad png - invalid compressed data response");
      }
      chunks.push(packer.packIDAT(compressedData));
      chunks.push(packer.packIEND());
      return Buffer.concat(chunks);
    };
  }
});

// node_modules/pngjs/lib/png-sync.js
var require_png_sync = __commonJS({
  "node_modules/pngjs/lib/png-sync.js"(exports) {
    "use strict";
    var parse = require_parser_sync();
    var pack = require_packer_sync();
    exports.read = function(buffer, options) {
      return parse(buffer, options || {});
    };
    exports.write = function(png, options) {
      return pack(png, options);
    };
  }
});

// node_modules/pngjs/lib/png.js
var require_png = __commonJS({
  "node_modules/pngjs/lib/png.js"(exports) {
    "use strict";
    var util = __require("util");
    var Stream = __require("stream");
    var Parser = require_parser_async();
    var Packer = require_packer_async();
    var PNGSync = require_png_sync();
    var PNG3 = exports.PNG = function(options) {
      Stream.call(this);
      options = options || {};
      this.width = options.width | 0;
      this.height = options.height | 0;
      this.data = this.width > 0 && this.height > 0 ? Buffer.alloc(4 * this.width * this.height) : null;
      if (options.fill && this.data) {
        this.data.fill(0);
      }
      this.gamma = 0;
      this.readable = this.writable = true;
      this._parser = new Parser(options);
      this._parser.on("error", this.emit.bind(this, "error"));
      this._parser.on("close", this._handleClose.bind(this));
      this._parser.on("metadata", this._metadata.bind(this));
      this._parser.on("gamma", this._gamma.bind(this));
      this._parser.on(
        "parsed",
        function(data) {
          this.data = data;
          this.emit("parsed", data);
        }.bind(this)
      );
      this._packer = new Packer(options);
      this._packer.on("data", this.emit.bind(this, "data"));
      this._packer.on("end", this.emit.bind(this, "end"));
      this._parser.on("close", this._handleClose.bind(this));
      this._packer.on("error", this.emit.bind(this, "error"));
    };
    util.inherits(PNG3, Stream);
    PNG3.sync = PNGSync;
    PNG3.prototype.pack = function() {
      if (!this.data || !this.data.length) {
        this.emit("error", "No data provided");
        return this;
      }
      process.nextTick(
        function() {
          this._packer.pack(this.data, this.width, this.height, this.gamma);
        }.bind(this)
      );
      return this;
    };
    PNG3.prototype.parse = function(data, callback) {
      if (callback) {
        let onParsed, onError;
        onParsed = function(parsedData) {
          this.removeListener("error", onError);
          this.data = parsedData;
          callback(null, this);
        }.bind(this);
        onError = function(err) {
          this.removeListener("parsed", onParsed);
          callback(err, null);
        }.bind(this);
        this.once("parsed", onParsed);
        this.once("error", onError);
      }
      this.end(data);
      return this;
    };
    PNG3.prototype.write = function(data) {
      this._parser.write(data);
      return true;
    };
    PNG3.prototype.end = function(data) {
      this._parser.end(data);
    };
    PNG3.prototype._metadata = function(metadata) {
      this.width = metadata.width;
      this.height = metadata.height;
      this.emit("metadata", metadata);
    };
    PNG3.prototype._gamma = function(gamma) {
      this.gamma = gamma;
    };
    PNG3.prototype._handleClose = function() {
      if (!this._parser.writable && !this._packer.readable) {
        this.emit("close");
      }
    };
    PNG3.bitblt = function(src, dst, srcX, srcY, width, height, deltaX, deltaY) {
      srcX |= 0;
      srcY |= 0;
      width |= 0;
      height |= 0;
      deltaX |= 0;
      deltaY |= 0;
      if (srcX > src.width || srcY > src.height || srcX + width > src.width || srcY + height > src.height) {
        throw new Error("bitblt reading outside image");
      }
      if (deltaX > dst.width || deltaY > dst.height || deltaX + width > dst.width || deltaY + height > dst.height) {
        throw new Error("bitblt writing outside image");
      }
      for (let y = 0; y < height; y++) {
        src.data.copy(
          dst.data,
          (deltaY + y) * dst.width + deltaX << 2,
          (srcY + y) * src.width + srcX << 2,
          (srcY + y) * src.width + srcX + width << 2
        );
      }
    };
    PNG3.prototype.bitblt = function(dst, srcX, srcY, width, height, deltaX, deltaY) {
      PNG3.bitblt(this, dst, srcX, srcY, width, height, deltaX, deltaY);
      return this;
    };
    PNG3.adjustGamma = function(src) {
      if (src.gamma) {
        for (let y = 0; y < src.height; y++) {
          for (let x = 0; x < src.width; x++) {
            let idx = src.width * y + x << 2;
            for (let i = 0; i < 3; i++) {
              let sample = src.data[idx + i] / 255;
              sample = Math.pow(sample, 1 / 2.2 / src.gamma);
              src.data[idx + i] = Math.round(sample * 255);
            }
          }
        }
        src.gamma = 0;
      }
    };
    PNG3.prototype.adjustGamma = function() {
      PNG3.adjustGamma(this);
    };
  }
});

// src/main.ts
import { existsSync } from "node:fs";
import { mkdir as mkdir3, readdir as readdir3, rm as rm2, writeFile as writeFile3 } from "node:fs/promises";
import { basename as basename2, dirname as dirname2, resolve as resolve3 } from "node:path";
import { parseArgs } from "node:util";

// src/comment.ts
import { createHash } from "node:crypto";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join as join2 } from "node:path";

// src/compare.ts
import { readdir, readFile } from "node:fs/promises";
import { join, sep } from "node:path";

// node_modules/pixelmatch/index.js
function pixelmatch(img1, img2, output, width, height, options = {}) {
  const {
    threshold = 0.1,
    alpha = 0.1,
    aaColor = [255, 255, 0],
    diffColor = [255, 0, 0],
    includeAA,
    diffColorAlt,
    diffMask
  } = options;
  if (!isPixelData(img1) || !isPixelData(img2) || output && !isPixelData(output))
    throw new Error("Image data: Uint8Array, Uint8ClampedArray or Buffer expected.");
  if (img1.length !== img2.length || output && output.length !== img1.length)
    throw new Error("Image sizes do not match.");
  if (img1.length !== width * height * 4) throw new Error("Image data size does not match width/height.");
  const len = width * height;
  const a32 = new Uint32Array(img1.buffer, img1.byteOffset, len);
  const b32 = new Uint32Array(img2.buffer, img2.byteOffset, len);
  let identical = true;
  for (let i = 0; i < len; i++) {
    if (a32[i] !== b32[i]) {
      identical = false;
      break;
    }
  }
  if (identical) {
    if (output && !diffMask) {
      for (let i = 0; i < len; i++) drawGrayPixel(img1, 4 * i, alpha, output);
    }
    return 0;
  }
  const maxDelta = 35215 * threshold * threshold;
  const [aaR, aaG, aaB] = aaColor;
  const [diffR, diffG, diffB] = diffColor;
  const [altR, altG, altB] = diffColorAlt || diffColor;
  let diff = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const pos = i * 4;
      const delta = a32[i] === b32[i] ? 0 : colorDelta(img1, img2, pos, pos, false);
      if (Math.abs(delta) > maxDelta) {
        const isAA = antialiased(img1, x, y, width, height, a32, b32) || antialiased(img2, x, y, width, height, b32, a32);
        if (!includeAA && isAA) {
          if (output && !diffMask) drawPixel(output, pos, aaR, aaG, aaB);
        } else {
          if (output) {
            if (delta < 0) {
              drawPixel(output, pos, altR, altG, altB);
            } else {
              drawPixel(output, pos, diffR, diffG, diffB);
            }
          }
          diff++;
        }
      } else if (output && !diffMask) {
        drawGrayPixel(img1, pos, alpha, output);
      }
    }
  }
  return diff;
}
function isPixelData(arr) {
  return ArrayBuffer.isView(arr) && arr.BYTES_PER_ELEMENT === 1;
}
function antialiased(img, x1, y1, width, height, a32, b32) {
  const x0 = Math.max(x1 - 1, 0);
  const y0 = Math.max(y1 - 1, 0);
  const x2 = Math.min(x1 + 1, width - 1);
  const y2 = Math.min(y1 + 1, height - 1);
  const pos = y1 * width + x1;
  let zeroes = x1 === x0 || x1 === x2 || y1 === y0 || y1 === y2 ? 1 : 0;
  let min = 0;
  let max = 0;
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  for (let x = x0; x <= x2; x++) {
    for (let y = y0; y <= y2; y++) {
      if (x === x1 && y === y1) continue;
      const delta = colorDelta(img, img, pos * 4, (y * width + x) * 4, true);
      if (delta === 0) {
        zeroes++;
        if (zeroes > 2) return false;
      } else if (delta < min) {
        min = delta;
        minX = x;
        minY = y;
      } else if (delta > max) {
        max = delta;
        maxX = x;
        maxY = y;
      }
    }
  }
  if (min === 0 || max === 0) return false;
  return hasManySiblings(a32, minX, minY, width, height) && hasManySiblings(b32, minX, minY, width, height) || hasManySiblings(a32, maxX, maxY, width, height) && hasManySiblings(b32, maxX, maxY, width, height);
}
function hasManySiblings(img, x1, y1, width, height) {
  const x0 = Math.max(x1 - 1, 0);
  const y0 = Math.max(y1 - 1, 0);
  const x2 = Math.min(x1 + 1, width - 1);
  const y2 = Math.min(y1 + 1, height - 1);
  const val = img[y1 * width + x1];
  let zeroes = x1 === x0 || x1 === x2 || y1 === y0 || y1 === y2 ? 1 : 0;
  for (let x = x0; x <= x2; x++) {
    for (let y = y0; y <= y2; y++) {
      if (x === x1 && y === y1) continue;
      zeroes += +(val === img[y * width + x]);
      if (zeroes > 2) return true;
    }
  }
  return false;
}
function colorDelta(img1, img2, k, m, yOnly) {
  const r1 = img1[k];
  const g1 = img1[k + 1];
  const b1 = img1[k + 2];
  const a1 = img1[k + 3];
  const r2 = img2[m];
  const g2 = img2[m + 1];
  const b2 = img2[m + 2];
  const a2 = img2[m + 3];
  let dr = r1 - r2;
  let dg = g1 - g2;
  let db = b1 - b2;
  const da = a1 - a2;
  if (!dr && !dg && !db && !da) return 0;
  if (a1 < 255 || a2 < 255) {
    const rb = 48 + 159 * (k % 2);
    const gb = 48 + 159 * ((k / 1.618033988749895 | 0) % 2);
    const bb = 48 + 159 * ((k / 2.618033988749895 | 0) % 2);
    dr = (r1 * a1 - r2 * a2 - rb * da) / 255;
    dg = (g1 * a1 - g2 * a2 - gb * da) / 255;
    db = (b1 * a1 - b2 * a2 - bb * da) / 255;
  }
  const y = dr * 0.29889531 + dg * 0.58662247 + db * 0.11448223;
  if (yOnly) return y;
  const i = dr * 0.59597799 - dg * 0.2741761 - db * 0.32180189;
  const q = dr * 0.21147017 - dg * 0.52261711 + db * 0.31114694;
  const delta = 0.5053 * y * y + 0.299 * i * i + 0.1957 * q * q;
  return y > 0 ? -delta : delta;
}
function drawPixel(output, pos, r, g, b) {
  output[pos + 0] = r;
  output[pos + 1] = g;
  output[pos + 2] = b;
  output[pos + 3] = 255;
}
function drawGrayPixel(img, i, alpha, output) {
  const val = 255 + (img[i] * 0.29889531 + img[i + 1] * 0.58662247 + img[i + 2] * 0.11448223 - 255) * alpha * img[i + 3] / 255;
  drawPixel(output, i, val, val, val);
}

// src/compare.ts
var import_pngjs = __toESM(require_png(), 1);

// src/config.ts
var config = {
  colorThreshold: 0,
  pixelmatchIncludeAA: true,
  minDiffPixels: 8,
  diffColor: [219, 39, 119],
  reportLimit: 300,
  summaryLimit: 20,
  commentLimit: 10
};

// src/compare.ts
var differencesOf = ({ comparisons }) => comparisons.filter(({ status }) => status !== "unchanged").sort(
  (a, b) => Number(a.status === "changed") - Number(b.status === "changed") || b.diffRatio - a.diffRatio
);
async function compareAll({
  baselineDir: baselineDir2,
  currentDir: currentDir2,
  minDiffPixels: minDiffPixels2,
  colorThreshold: colorThreshold2
}) {
  const [baselineKeys, currentKeys] = await Promise.all([
    listPngKeys(baselineDir2),
    listPngKeys(currentDir2)
  ]);
  if (currentKeys.size === 0) {
    throw new Error(`\u64AE\u5F71\u7D50\u679C\u304C 1 \u679A\u3082\u3042\u308A\u307E\u305B\u3093: ${currentDir2}`);
  }
  const keys = [.../* @__PURE__ */ new Set([...baselineKeys, ...currentKeys])].sort();
  const results = await Array.fromAsync(
    keys,
    (key) => compareOne({
      key,
      baselineDir: baselineDir2,
      currentDir: currentDir2,
      baselineKeys,
      currentKeys,
      minDiffPixels: minDiffPixels2,
      colorThreshold: colorThreshold2
    })
  );
  const comparisons = results.map(({ comparison }) => comparison);
  const countOf = (status) => comparisons.filter((comparison) => comparison.status === status).length;
  return {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    total: comparisons.length,
    changed: countOf("changed"),
    added: countOf("added"),
    removed: countOf("removed"),
    unchanged: countOf("unchanged"),
    comparisons,
    diffImages: new Map(
      results.flatMap(
        ({ comparison, diffImage }) => diffImage ? [[comparison.key, diffImage]] : []
      )
    )
  };
}
async function compareOne(input) {
  const inBaseline = input.baselineKeys.has(input.key);
  const inCurrent = input.currentKeys.has(input.key);
  if (!inBaseline || !inCurrent) {
    const directory = inCurrent ? input.currentDir : input.baselineDir;
    const image = await readPng(join(directory, `${input.key}.png`));
    return {
      comparison: {
        key: input.key,
        status: inCurrent ? "added" : "removed",
        diffPixels: 0,
        diffRatio: 0,
        width: image.width,
        height: image.height,
        sizeChanged: false,
        diffRegions: [],
        [inCurrent ? "currentSize" : "baselineSize"]: sizeOf(image)
      }
    };
  }
  const baseline = await readPng(join(input.baselineDir, `${input.key}.png`));
  const current = await readPng(join(input.currentDir, `${input.key}.png`));
  const width = Math.max(baseline.width, current.width);
  const height = Math.max(baseline.height, current.height);
  const diff = new import_pngjs.PNG({ width, height });
  const diffPixels = pixelmatch(
    pad(baseline, width, height).data,
    pad(current, width, height).data,
    diff.data,
    width,
    height,
    {
      threshold: input.colorThreshold,
      includeAA: config.pixelmatchIncludeAA,
      diffMask: true,
      diffColor: [...config.diffColor]
    }
  );
  const sizeChanged = baseline.width !== current.width || baseline.height !== current.height;
  const changed = sizeChanged || diffPixels > input.minDiffPixels;
  return {
    comparison: {
      key: input.key,
      status: changed ? "changed" : "unchanged",
      diffPixels,
      diffRatio: diffPixels / (width * height),
      width,
      height,
      sizeChanged,
      diffRegions: changed ? regionStartsOf(diff) : [],
      baselineSize: sizeOf(baseline),
      currentSize: sizeOf(current)
    },
    diffImage: changed ? import_pngjs.PNG.sync.write(diff) : void 0
  };
}
async function listPngKeys(dir) {
  const images = (await readdir(dir, { recursive: true })).filter((name) => /\.png$/i.test(name));
  const unsupported = images.filter((name) => name.includes(sep) || !name.endsWith(".png"));
  if (unsupported.length > 0) {
    throw new Error(`\u6BD4\u8F03\u3067\u304D\u306A\u3044\u7F6E\u304D\u65B9\u306E\u753B\u50CF\u304C\u3042\u308A\u307E\u3059\uFF08\u76F4\u4E0B\u306E .png \u3060\u3051\u3092\u6BD4\u3079\u308B\uFF09: ${join(dir, unsupported[0])} \u306A\u3069 ${unsupported.length} \u4EF6`);
  }
  return new Set(images.map((name) => name.slice(0, -4)));
}
var REGION_GAP = 40;
function regionStartsOf({ data, width, height }) {
  const rows = Array.from({ length: height }, (_, y) => y).filter(
    (y) => data.subarray(y * width * 4, (y + 1) * width * 4).some((value, i) => i % 4 === 3 && value > 0)
  );
  return rows.filter((y, i) => i === 0 || y - rows[i - 1] > REGION_GAP);
}
var sizeOf = ({ width, height }) => ({ width, height });
async function readPng(path) {
  try {
    return import_pngjs.PNG.sync.read(await readFile(path));
  } catch (error) {
    throw new Error(`PNG \u3092\u8AAD\u3081\u307E\u305B\u3093: ${path}`, { cause: error });
  }
}
function pad(image, width, height) {
  if (image.width === width && image.height === height) return image;
  const padded = new import_pngjs.PNG({ width, height, fill: true });
  import_pngjs.PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0);
  return padded;
}

// src/describe.ts
var SIZE_LABELS = { pc: "PC", mobile: "\u30B9\u30DE\u30DB" };
var nameOf = ({ key }) => {
  const separator = key.lastIndexOf("--");
  if (separator <= 0) return { screen: key, size: "" };
  const size = key.slice(separator + 2);
  return { screen: key.slice(0, separator), size: Object.hasOwn(SIZE_LABELS, size) ? SIZE_LABELS[size] : size };
};
var groupByScreen = (comparisons) => [...Map.groupBy(comparisons, (comparison) => nameOf(comparison).screen)].map(
  ([name, variants]) => ({ name, variants: variants.toSorted((a, b) => b.width - a.width) })
);
var percent = (ratio) => ratio < 0.01 ? "1% \u672A\u6E80" : `${Math.round(ratio * 100)}%`;
var describeSize = ({ sizeChanged, baselineSize, currentSize }) => {
  if (!sizeChanged || !baselineSize || !currentSize) return "";
  const changes = [
    { label: "\u5E45", from: baselineSize.width, to: currentSize.width },
    { label: "\u9AD8\u3055", from: baselineSize.height, to: currentSize.height }
  ];
  return changes.filter(({ from, to }) => from !== to).map(({ label, from, to }) => `${label} ${from} \u2192 ${to}px`).join("\u3001");
};
var describeChange = (comparison) => {
  if (comparison.status === "added") return "\u8FFD\u52A0\u3055\u308C\u305F\u753B\u9762";
  if (comparison.status === "removed") return "\u7121\u304F\u306A\u3063\u305F\u753B\u9762";
  return [`${percent(comparison.diffRatio)} \u304C\u5909\u5316`, describeSize(comparison)].filter(Boolean).join("\u3001");
};

// src/comment.ts
var SIDES = {
  before: { label: "\u5909\u66F4\u524D", directory: "baselineDir" },
  after: { label: "\u5909\u66F4\u5F8C", directory: "currentDir" }
};
var PICTURES = {
  changed: ["before", "after"],
  added: ["after"],
  removed: ["before"],
  unchanged: []
};
var escapeName = (value) => value.replace(/[^\p{L}\p{N} -]/gu, (character) => `&#${character.codePointAt(0)};`);
var imageName = (index) => `${String(index + 1).padStart(2, "0")}.png`;
var compareLink = ({ status }, index) => {
  if (status !== "changed") return "";
  const anchor = createHash("sha256").update(imageName(index)).digest("hex");
  return ` <a href="%COMPARE_URL%#diff-${anchor}">\u6BD4\u8F03\u3092\u958B\u304F</a>`;
};
var table = ({ status }, index) => {
  const sides = PICTURES[status];
  return [
    `| ${sides.map((side) => SIDES[side].label).join(" | ")} |`,
    `|${sides.map(() => "---").join("|")}|`,
    `| ${sides.map((side) => `![${SIDES[side].label}](./${side}/${imageName(index)})`).join(" | ")} |`
  ].join("\n");
};
var variant = (comparison, index, folded) => {
  const { size } = nameOf(comparison);
  const name = (tag) => size ? `${tag(`<code>${escapeName(size)}</code>`)} ` : "";
  if (!folded) {
    return `${name((value) => `**${value}**`)}${describeChange(comparison)}${compareLink(comparison, index)}

${table(comparison, index)}`;
  }
  const summary2 = `${name((value) => `<b>${value}</b>`)}${describeChange(comparison)}${compareLink(comparison, index)}`;
  return `<details><summary>${summary2}</summary>

${table(comparison, index)}

</details>`;
};
var sections = (screens) => {
  const ordered = screens.flatMap(({ variants }) => variants);
  return screens.flatMap(({ name, variants }) => [
    `#### <code>${escapeName(name)}</code>`,
    ...variants.map(
      (comparison, position) => variant(comparison, ordered.indexOf(comparison), position > 0)
    )
  ]);
};
var markdown = ({ total }, screens, count) => {
  if (count === 0) {
    return ["### \u753B\u9762\u306E\u5909\u66F4: \u306A\u3057", `${total} \u679A\u3092\u6BD4\u3079\u3001\u5909\u308F\u3063\u305F\u753B\u9762\u306F\u3042\u308A\u307E\u305B\u3093\u3067\u3057\u305F\u3002`];
  }
  const omitted = count - config.commentLimit;
  return [
    `### \u753B\u9762\u306E\u5909\u66F4: ${total} \u679A\u306E\u3046\u3061 ${count} \u679A`,
    "**[\u62E1\u5927\u30FB\u91CD\u306D\u5408\u308F\u305B\u30FB\u5DEE\u5206\u306E\u8272\u4ED8\u3051\u3067\u898B\u308B](%REPORT_URL%)**",
    ...sections(screens),
    ...omitted > 0 ? [`\u307B\u304B ${omitted} \u679A\u306F\u30EC\u30DD\u30FC\u30C8\u3067\u898B\u3089\u308C\u307E\u3059\u3002`] : []
  ];
};
async function writeComment(input) {
  const differences = differencesOf(input.report);
  const screens = groupByScreen(differences.slice(0, config.commentLimit));
  await Promise.all(
    Object.keys(SIDES).map((side) => mkdir(join2(input.outDir, side), { recursive: true }))
  );
  await Promise.all(
    screens.flatMap(({ variants }) => variants).flatMap(
      (comparison, index) => PICTURES[comparison.status].map(
        (side) => copyFile(
          join2(input[SIDES[side].directory], `${comparison.key}.png`),
          join2(input.outDir, side, imageName(index))
        )
      )
    )
  );
  const blocks = markdown(input.report, screens, differences.length);
  await writeFile(join2(input.outDir, "comment.md"), `${blocks.join("\n\n")}
`);
}

// src/open.ts
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { request } from "node:http";
import { join as join4, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

// .claude-plugin/plugin.json
var plugin_default = {
  name: "github-vrt",
  description: "PR \u306E\u5909\u66F4\u524D\u5F8C\u306E\u753B\u9762\u3092\u6BD4\u3079\u3001\u5DEE\u5206\u306E\u3042\u308B\u753B\u9762\u3060\u3051\u3092 GitHub PR Artifacts \u3068 PR \u30B3\u30E1\u30F3\u30C8\u306B\u8F09\u305B\u308B\u3002Claude \u306F\u753B\u50CF\u3092\u958B\u304B\u305A\u3001\u8981\u7D04\u3060\u3051\u3092\u8AAD\u3080\u3002",
  version: "0.3.1",
  license: "MIT",
  keywords: [
    "vrt",
    "visual-regression",
    "screenshot",
    "pull-request"
  ]
};

// src/run.ts
import { homedir } from "node:os";
import { join as join3 } from "node:path";
var RUN_ID = /^\d{8}T\d{9}Z-[0-9a-f]{8}$/;
var RUN_FILE = "run.json";
var REPORT_FILE = "report.html";
var stateDir = (env = process.env) => env.GITHUB_VRT_STATE_DIR || join3(env.XDG_STATE_HOME || join3(homedir(), ".local", "state"), "github-vrt");
var runsDir = (env = process.env) => join3(stateDir(env), "runs");

// src/open.ts
var VERSION = plugin_default.version;
var socketPath = () => join4(resolve(stateDir()), "server.sock");
var SOCKET_PATH_LIMIT = 103;
var WAIT_MS = 5e3;
var POLL_MS = 50;
var requestControl = (method, path, payload) => new Promise((done) => {
  const client = request({ socketPath: socketPath(), method, path, agent: false, timeout: 5e3 }, (response) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(chunk));
    response.on("end", () => done({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() }));
    response.on("error", () => done(void 0));
  });
  client.on("timeout", () => client.destroy());
  client.on("error", () => done(void 0));
  client.on("close", () => done(void 0));
  client.end(payload && JSON.stringify(payload));
});
var serverStatus = async () => {
  const reply = await requestControl("GET", "/status");
  return reply?.status === 200 ? JSON.parse(reply.body) : void 0;
};
var isOlder = (version, than) => {
  const [left, right] = [version, than].map((value) => value.split(".").map(Number));
  const index = right.findIndex((part, at) => part !== (left[at] ?? 0));
  return index >= 0 && (left[index] ?? 0) < right[index];
};
var waitUntil = async (isDone, deadline = Date.now() + WAIT_MS) => {
  if (await isDone()) return true;
  if (Date.now() > deadline) return false;
  await sleep(POLL_MS);
  return waitUntil(isDone, deadline);
};
var SERVER_ENV = ["PATH", "HOME", "TZ", "LANG", "GITHUB_VRT_IDLE_MS", "GITHUB_VRT_SETTLE_MS"];
var serverEnv = () => Object.fromEntries(SERVER_ENV.map((name) => [name, process.env[name]]));
var startServer = () => {
  const root = resolve(stateDir());
  mkdirSync(root, { recursive: true, mode: 448 });
  const child = spawn(process.execPath, [fileURLToPath(new URL("./serve.mjs", import.meta.url))], {
    cwd: root,
    env: { ...serverEnv(), GITHUB_VRT_STATE_DIR: root },
    detached: true,
    stdio: "ignore"
  });
  child.on("error", () => {
  });
  child.unref();
};
var ensureServer = async () => {
  if (Buffer.byteLength(socketPath()) > SOCKET_PATH_LIMIT) {
    throw new Error(`\u4FDD\u5B58\u5148\u306E\u30D1\u30B9\u304C\u9577\u3059\u304E\u307E\u3059\uFF08${socketPath()}\uFF09\u3002GITHUB_VRT_STATE_DIR \u3092\u77ED\u3044\u30D1\u30B9\u306B\u3057\u3066\u304F\u3060\u3055\u3044`);
  }
  const running = await serverStatus();
  if (running && !isOlder(running.version, VERSION)) return;
  if (running) {
    await requestControl("POST", "/shutdown");
    const isReplaced = async () => {
      const status = await serverStatus();
      return !status || !isOlder(status.version, VERSION);
    };
    if (!await waitUntil(isReplaced)) {
      throw new Error("\u4E00\u89A7\u753B\u9762\u306E\u53E4\u3044\u30B5\u30FC\u30D0\u30FC\u304C\u7D42\u4E86\u3057\u307E\u305B\u3093\u3002\u5C11\u3057\u5F85\u3063\u3066\u3001\u3082\u3046\u4E00\u5EA6\u5B9F\u884C\u3057\u3066\u304F\u3060\u3055\u3044");
    }
  }
  startServer();
  if (!await waitUntil(async () => Boolean(await serverStatus()))) {
    throw new Error("\u4E00\u89A7\u753B\u9762\u306E\u30B5\u30FC\u30D0\u30FC\u3092\u8D77\u52D5\u3067\u304D\u307E\u305B\u3093\u3002\u30DD\u30FC\u30C8 47831\u301C47835 \u304C\u7A7A\u3044\u3066\u3044\u308B\u304B\u78BA\u304B\u3081\u3066\u304F\u3060\u3055\u3044");
  }
};
var launchBrowser = (url) => new Promise((done, reject) => {
  const command = process.env.GITHUB_VRT_BROWSER || (process.platform === "darwin" ? "open" : "xdg-open");
  const child = spawn(command, [url], { detached: true, stdio: "ignore" });
  const timer = setTimeout(() => {
    child.unref();
    done();
  }, WAIT_MS);
  child.on("error", (cause) => {
    clearTimeout(timer);
    const message = `\u30D6\u30E9\u30A6\u30B6\u3092\u958B\u304F\u30B3\u30DE\u30F3\u30C9\uFF08${command}\uFF09\u3092\u5B9F\u884C\u3067\u304D\u307E\u305B\u3093\u3002GITHUB_VRT_BROWSER \u306B\u5B9F\u884C\u30D5\u30A1\u30A4\u30EB\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044`;
    reject(new Error(message, { cause }));
  });
  child.on("exit", (code) => {
    clearTimeout(timer);
    if (code === 0) return done();
    reject(new Error(`\u30D6\u30E9\u30A6\u30B6\u3092\u958B\u304F\u30B3\u30DE\u30F3\u30C9\uFF08${command}\uFF09\u304C\u5931\u6557\u3057\u307E\u3057\u305F\uFF08\u7D42\u4E86\u30B3\u30FC\u30C9 ${code}\uFF09`));
  });
});
var announce = async (id, retries = 4) => {
  await ensureServer();
  const reply = await requestControl("POST", "/announce", { id });
  if (reply?.status === 200) return reply;
  if (reply && reply.status !== 503 || retries === 0) throw new Error("\u4E00\u89A7\u753B\u9762\u306E\u30B5\u30FC\u30D0\u30FC\u304C\u5FDC\u7B54\u3057\u307E\u305B\u3093\u3002\u3082\u3046\u4E00\u5EA6\u5B9F\u884C\u3057\u3066\u304F\u3060\u3055\u3044");
  return announce(id, retries - 1);
};
async function openRun(id) {
  const { CI, SSH_CONNECTION, GITHUB_VRT_BROWSER } = process.env;
  if (!GITHUB_VRT_BROWSER && (CI || SSH_CONNECTION)) {
    console.log("\u8868\u793A: \u7701\u7565\u3057\u307E\u3057\u305F\uFF08\u74B0\u5883\u5909\u6570 CI \u304B SSH_CONNECTION \u304C\u3042\u308B\u305F\u3081\uFF09");
    return;
  }
  const reply = await announce(id);
  const result = JSON.parse(reply.body);
  if (result.state === "delivered") {
    console.log("\u8868\u793A: \u958B\u3044\u3066\u3044\u308B\u4E00\u89A7\u753B\u9762\u306B\u65B0\u7740\u3092\u51FA\u3057\u307E\u3057\u305F");
    return;
  }
  if (result.state === "queued") {
    console.log("\u8868\u793A: \u307B\u304B\u306E\u6BD4\u8F03\u304C\u958B\u3044\u3066\u3044\u308B\u9014\u4E2D\u306E\u4E00\u89A7\u753B\u9762\u306B\u3001\u65B0\u7740\u3068\u3057\u3066\u51FA\u3057\u307E\u3059");
    return;
  }
  await launchBrowser(result.url).catch(async (error) => {
    await requestControl("POST", "/launch-failed");
    throw error;
  });
  console.log("\u8868\u793A: \u30D6\u30E9\u30A6\u30B6\u3067\u958B\u304D\u307E\u3057\u305F");
}

// src/report.ts
import { readFile as readFile2 } from "node:fs/promises";
import { join as join5 } from "node:path";

// src/icons.ts
var icon = (path) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
var LEFT = '<rect x="1.5" y="2.5" width="5" height="11" rx="1"/>';
var RIGHT = '<rect x="9.5" y="2.5" width="5" height="11" rx="1"/>';
var filled = (shape) => shape.replace("/>", ' fill="currentColor"/>');
var ICONS = {
  before: icon(filled(LEFT) + RIGHT),
  after: icon(LEFT + filled(RIGHT)),
  side: icon(LEFT + RIGHT),
  diff: icon('<rect x="2" y="1.5" width="12" height="13" rx="1.5"/><path d="M8 4v4M6 6h4M6 11.5h4"/>'),
  overlay: icon('<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><rect x="5.5" y="5.5" width="9" height="9" rx="1"/>'),
  fit: icon('<path d="M1.5 3v10M14.5 3v10M4 8h8M6 6 4 8l2 2M10 6l2 2-2 2"/>'),
  previous: icon('<path d="m10 3.5-4.5 4.5 4.5 4.5"/>'),
  next: icon('<path d="m6 3.5 4.5 4.5-4.5 4.5"/>'),
  close: icon('<path d="m4 4 8 8M12 4l-8 8"/>'),
  open: icon('<path d="m4 6 4 4 4-4"/>'),
  menu: icon('<path d="M1.5 3.5h13M1.5 8h13M1.5 12.5h13"/>'),
  all: icon('<rect x="2" y="2" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="2" width="4.5" height="4.5" rx="1"/><rect x="2" y="9.5" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="9.5" width="4.5" height="4.5" rx="1"/>'),
  changed: icon('<circle cx="8" cy="8" r="3.5" fill="currentColor"/>'),
  added: icon('<path d="M8 3v10M3 8h10"/>'),
  removed: icon('<path d="M3 8h10"/>'),
  pullRequest: icon('<circle cx="4" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><circle cx="12" cy="12.5" r="1.75"/><path d="M4 5.25v5.5M12 10.75V6a2.5 2.5 0 0 0-2.5-2.5H8M9.5 1.5l-2 2 2 2"/>'),
  code: icon('<path d="m5 4.5-3.5 3.5 3.5 3.5M11 4.5l3.5 3.5-3.5 3.5M9.25 2.5l-2.5 11"/>'),
  github: '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>',
  commit: icon('<circle cx="8" cy="8" r="2.75"/><path d="M1 8h4.25M10.75 8H15"/>')
};

// src/style.ts
var THEME = `
:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --well: #f1f2f4;
  --line: #dfe2e6;
  --text: #1c1f23;
  --muted: #5f6670;
  --accent: #0b62d6;
  --header: 78px;
  --changed: #db2777;
  --added: #1a7f37;
  --removed: #c5303a;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f1216;
    --well: #1a1e24;
    --line: #2f353d;
    --text: #e8eaed;
    --muted: #9aa2ad;
    --accent: #6cabff;
    --changed: #f472b6;
    --added: #56c271;
    --removed: #ff8a80;
  }
}
`;
var STYLE = `${THEME}html { scroll-padding-top: calc(var(--header) + 16px); }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.6 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, h2, p, figure { margin: 0; }
button { font: inherit; color: inherit; cursor: pointer; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 12px 32px 12px 20px;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}
header * { scroll-margin-top: calc(-16px - var(--header)); }
header h1 { font-size: 16px; line-height: 1.5; }
header h1:target, header:has(h1:target) .created { display: none; }
header p { color: var(--muted); font-size: 13px; }
.title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.summary { display: flex; flex-wrap: wrap; gap: 6px 24px; align-items: center; justify-content: space-between; }
.segments {
  display: flex;
  flex: none;
  padding: 2px;
  background: var(--well);
  border-radius: 8px;
}
.segments label { position: relative; cursor: pointer; }
.segments input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: inherit; }
.segments span, .segments button {
  display: block;
  padding: 3px 12px;
  background: none;
  border: 0;
  border-radius: 6px;
  color: var(--muted);
  font-size: 13px;
}
.segments small { font-size: 12px; font-variant-numeric: tabular-nums; }
.segments label:hover span, .segments button:hover { color: var(--text); }
.segments :checked + span, .segments button[aria-pressed="true"] {
  background: var(--bg);
  color: var(--text);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
}
.segments :focus-visible + span { outline: 2px solid var(--accent); }
.segments.icons { background: none; }
.segments.icons :is(span, button) { display: grid; place-items: center; width: 34px; height: 28px; padding: 0; }
.segments button:disabled { opacity: 0.35; cursor: default; }
.segments .filter { display: flex; gap: 6px; align-items: center; }
.filter.changed svg { color: var(--changed); }
.filter.added svg { color: var(--added); }
.filter.removed svg { color: var(--removed); }
.fade { display: flex; gap: 8px; align-items: center; color: var(--muted); font-size: 12px; }
.fade input { width: 120px; margin: 0; accent-color: var(--accent); }

.nav-toggle, .viewer-close {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  background: none;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--muted);
}
.nav-toggle:hover, .viewer-close:hover, .nav-toggle[aria-expanded="true"] { background: var(--well); color: var(--text); }
.layout { display: grid; grid-template-columns: minmax(0, 1fr); }
#nav { padding: 16px 12px; }
@media (min-width: 900px) {
  body:not(.nav-toggled) .layout { grid-template-columns: 248px minmax(0, 1fr); }
  .nav-toggled #nav { display: none; }
  #nav {
    position: sticky;
    top: var(--header);
    align-self: start;
    height: calc(100dvh - var(--header));
    overflow: auto;
    border-right: 1px solid var(--line);
  }
}
@media (max-width: 899.98px) {
  body:not(.nav-toggled) #nav { display: none; }
  #nav {
    position: fixed;
    z-index: 1;
    top: var(--header);
    left: 0;
    width: min(300px, 85vw);
    max-height: calc(100dvh - var(--header));
    overflow: auto;
    background: var(--bg);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.24);
  }
}
#nav ul { margin: 0; padding: 0; list-style: none; }
#nav p { padding: 6px 8px 2px; font-weight: 600; overflow-wrap: anywhere; }
#nav li + li:has(p) { margin-top: 8px; }
#nav li li b { font-weight: 400; }
#nav button {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  padding: 4px 8px;
  background: none;
  border: 0;
  border-radius: 6px;
  text-align: left;
}
#nav button:hover { background: var(--well); }
#nav button[aria-current] { background: var(--well); box-shadow: inset 3px 0 0 var(--accent); }
#nav i {
  display: grid;
  flex: none;
  place-items: start center;
  width: 56px;
  max-height: 42px;
  overflow: hidden;
  background: var(--well);
  border-radius: 3px;
  outline: 1px solid var(--line);
}
#nav i img { display: block; }
#nav .flat i { display: none; }
.nav-text { display: flex; flex: 1; gap: 0 8px; align-items: baseline; justify-content: space-between; min-width: 0; }
#nav b { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
#nav b + span { flex: none; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
#nav b + .added { color: var(--added); }
#nav b + .removed { color: var(--removed); }

body:has([name="filter"][value="changed"]:checked) :is(.variant, #nav li[data-status]):not([data-status="changed"]),
body:has([name="filter"][value="added"]:checked) :is(.variant, #nav li[data-status]):not([data-status="added"]),
body:has([name="filter"][value="removed"]:checked) :is(.variant, #nav li[data-status]):not([data-status="removed"]),
body:has([name="filter"][value="changed"]:checked) :is(.screen, #nav li):not(:has([data-status="changed"]), [data-status]),
body:has([name="filter"][value="added"]:checked) :is(.screen, #nav li):not(:has([data-status="added"]), [data-status]),
body:has([name="filter"][value="removed"]:checked) :is(.screen, #nav li):not(:has([data-status="removed"]), [data-status]) {
  display: none;
}

main { min-height: calc(100dvh - var(--header)); padding: 0 32px 64px; background: var(--well); }
.screen { padding: 32px 0; }
.screen + .screen { border-top: 1px solid var(--line); }
.screen h2 { font-size: 20px; line-height: 1.3; overflow-wrap: anywhere; }
.variant { margin-top: 16px; outline: none; }
.variant + .variant { margin-top: 32px; }
.variant-bar { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; min-height: 32px; margin-bottom: 8px; }
.variant-name { display: flex; flex: 1; flex-wrap: wrap; gap: 0 12px; }
.variant:not(:has([value="overlay"]:checked)) .fade { display: none; }
.variant-name b:empty { display: none; }
.variant-name span { color: var(--muted); }
.pictures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, var(--picture)));
  gap: 24px;
  align-items: start;
}
@media (min-width: 721px) {
  .flat .pictures { grid-template-columns: minmax(0, calc(var(--picture) + 64px)); gap: 8px; }
  .flat figure { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 12px; align-items: center; }
  .flat figcaption { margin: 0; }
}
@media (max-width: 720px) {
  .flat .pictures { grid-template-columns: minmax(0, 1fr); }
}
figcaption { margin-bottom: 4px; color: var(--muted); font-size: 12px; }
.zoom {
  display: grid;
  width: 100%;
  padding: 0;
  background: var(--bg);
  border: 0;
  border-radius: 4px;
  outline: 1px solid var(--line);
  overflow: hidden;
  cursor: zoom-in;
}
.zoom:hover { outline-color: var(--muted); }
.zoom:focus-visible { outline: 2px solid var(--accent); }
.zoom img { grid-area: 1 / 1; display: block; width: 100%; }
html:not(.ready) .zoom { cursor: default; pointer-events: none; }
.diff { visibility: hidden; opacity: 0.4; }
.variant:has([value="diff"]:checked) .diff { visibility: visible; }
.variant:has([value="diff"]:checked) .pictures, .variant:has([value="overlay"]:checked) .pictures {
  grid-template-columns: minmax(0, var(--picture));
}
.variant:has([value="diff"]:checked) figure:first-child,
.variant:has([value="diff"]:checked) figcaption,
.variant:has([value="overlay"]:checked) figcaption { display: none; }
.variant:has([value="diff"]:checked) figure, .variant:has([value="overlay"]:checked) figure { display: block; }
.variant:has([value="overlay"]:checked) figure { grid-area: 1 / 1; }
.variant:has([value="overlay"]:checked) figure:last-child { opacity: var(--fade, 0.5); }

.unchanged { padding: 32px 0; border-top: 1px solid var(--line); color: var(--muted); }
.unchanged summary { cursor: pointer; }
.unchanged ul { margin: 12px 0 0; padding: 0; list-style: none; columns: 240px; }
.unchanged li { padding: 3px 0; break-inside: avoid; overflow-wrap: anywhere; }
.unchanged li span { margin-left: 8px; font-size: 12px; }

#viewer {
  --inset: 32px;
  width: calc(100vw - 2 * var(--inset));
  height: calc(100dvh - 2 * var(--inset));
  max-width: none;
  max-height: none;
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 24px 64px rgb(0 0 0 / 0.4);
  background: var(--well);
  color: var(--text);
}
#viewer::backdrop { background: rgb(0 0 0 / 0.6); }
#viewer[open] { display: flex; flex-direction: column; }
.viewer-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 8px 8px 8px 16px;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}
.viewer-bar h2 { flex: 1; min-width: 160px; font-size: 15px; overflow-wrap: anywhere; }
.viewer-bar h2 span { margin-left: 8px; color: var(--muted); font-weight: 400; }
.viewer-canvas { flex: 1; overflow: auto; overscroll-behavior: contain; padding: 24px 24px 72px; }
.viewer-bar .segments { background: var(--well); }
#viewer-fade {
  position: absolute;
  bottom: 16px;
  left: 50%;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--bg);
  box-shadow: 0 0 0 1px var(--line), 0 8px 24px rgb(0 0 0 / 0.24);
  transform: translateX(-50%);
}
#viewer-fade input { width: 200px; height: 40px; }
.viewer-canvas:focus-visible { outline-offset: -2px; }
.viewer-stage { position: relative; margin: 0 auto; background: var(--bg); outline: 1px solid var(--line); }
.viewer-stage img { position: absolute; top: 0; left: 0; }
.viewer-stage img[data-layer="diff"] { opacity: 0.4; }

@media (max-width: 720px) {
  header { align-items: start; gap: 12px; padding: 12px 16px; }
  header:has(h1:target) { align-items: center; }
  .segments span { padding: 3px 9px; }
  main { padding: 0 16px 48px; }
  .pictures { gap: 12px; }
  .viewer-canvas { padding: 12px 12px 72px; }
  .viewer-bar { gap: 4px 8px; padding-left: 12px; }
  .viewer-bar h2 { flex-basis: calc(100% - 64px); }
  .viewer-bar .segments { order: 1; }
  #viewer { --inset: 12px; }
  .variant .fade { gap: 4px; }
  .variant .fade input { width: 72px; }
}
@media (pointer: coarse) {
  .viewer-bar button, #nav button { min-height: 44px; }
  .nav-toggle, .viewer-close { width: 44px; height: 44px; }
}
`;

// src/page.ts
var escapeHtml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var STYLE2 = `${THEME}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  margin: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.5 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, p { margin: 0; font: inherit; }
button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
a { color: var(--accent); }
svg { display: block; flex: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.sub { color: var(--muted); font-size: 12px; }
.meta { display: flex; flex-wrap: wrap; gap: 0 12px; align-items: center; }
time { font-variant-numeric: tabular-nums; }
.count::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 50%; background: var(--muted); }
.count.changed::before { background: var(--changed); }
.count.added::before { background: var(--added); }
.count.removed::before { background: var(--removed); }

header { display: flex; flex: none; gap: 8px 24px; align-items: center; justify-content: space-between; padding: 8px 16px 8px 8px; border-bottom: 1px solid var(--line); }
header[inert] { background: var(--bg); filter: brightness(0.4); }
h1 { min-width: 0; }
.switch { display: flex; gap: 12px; align-items: center; max-width: 100%; padding: 4px 8px 4px 12px; border-radius: 8px; text-align: left; }
.switch:hover, .switch[aria-expanded="true"] { background: var(--well); }
.switch > span { display: grid; min-width: 0; }
.switch b, .switch .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.switch b { font-size: 16px; }
.switch .meta { display: block; }
.switch .meta > * + * { margin-left: 12px; }
.switch svg { color: var(--muted); }
#new-count { flex: none; padding: 0 8px; border-radius: 999px; background: var(--accent); color: var(--bg); font-size: 12px; font-weight: 600; }
.links { display: flex; flex: none; gap: 4px; align-items: center; }
.links span { margin-right: 4px; }
.links a { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 8px; color: var(--muted); }
.links a:hover { background: var(--well); color: var(--text); }

#runs {
  position: fixed;
  z-index: 2;
  top: calc(var(--top, 64px) + 4px);
  left: 8px;
  width: min(480px, calc(100vw - 16px));
  max-height: min(640px, calc(100dvh - var(--top, 64px) - 16px));
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  box-shadow: 0 16px 48px rgb(0 0 0 / 0.24);
}
#runs ul { margin: 0; padding: 8px; list-style: none; }
#runs a, .broken { display: grid; padding: 8px 12px; border-radius: 8px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
#runs a:hover, #runs a[aria-current] { background: var(--well); }
#runs a[aria-current] b { color: var(--accent); }
.badge { color: var(--accent); font-weight: 600; }
.backdrop { position: fixed; z-index: 1; inset: 0; }

main { display: flex; flex: 1; flex-direction: column; min-height: 0; }
iframe { flex: 1; width: 100%; min-height: 0; border: 0; }
.notice { padding: 24px 24px 0; }
h1.notice { font-size: 16px; font-weight: 600; }
p.notice { max-width: 640px; color: var(--muted); }
.toast {
  position: fixed;
  z-index: 1;
  right: 16px;
  bottom: 16px;
  display: flex;
  gap: 12px;
  align-items: start;
  max-width: min(440px, calc(100vw - 32px));
  padding: 12px 12px 12px 16px;
  border-radius: 12px;
  background: var(--text);
  color: var(--bg);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.24);
  overflow-wrap: anywhere;
}
.toast:not(:has(#status > *)) { display: none; }
#status { display: grid; gap: 4px; min-width: 0; }
.toast a, #status button { justify-self: start; color: inherit; font-weight: 600; text-decoration: underline; }
.toast > button { padding: 4px; border-radius: 4px; }
.toast :focus-visible { outline-color: currentColor; }
@media (max-width: 799.98px) {
  header { gap: 4px; padding: 8px; }
  .links { gap: 0; }
  .links span { margin: 0; }
}
@media (pointer: coarse) {
  .links a, .toast > button { display: grid; place-items: center; width: 44px; height: 44px; }
}
`;

// src/viewer.ts
var button = (attributes, name, content) => `<button ${attributes} aria-label="${name}" title="${name}">${content}</button>`;
var fadeSlider = (attributes = "") => `<span class="fade">\u524D<input type="range" min="0" max="100" value="50" aria-label="\u5909\u66F4\u5F8C\u306E\u6FC3\u3055" title="\u5909\u66F4\u5F8C\u306E\u6FC3\u3055" ${attributes}>\u5F8C</span>`;
var VIEWER = `
<dialog id="viewer" aria-labelledby="viewer-title">
  <div class="viewer-bar">
    <h2 id="viewer-title"></h2>
    <div class="segments icons" id="viewer-views" role="group" aria-label="\u8868\u793A">
      ${button('data-view="base"', "\u5909\u66F4\u524D\uFF08Space \u3067\u5207\u308A\u66FF\u3048\uFF09", ICONS.before)}
      ${button('data-view="head"', "\u5909\u66F4\u5F8C\uFF08Space \u3067\u5207\u308A\u66FF\u3048\uFF09", ICONS.after)}
      ${button('data-view="diff"', "\u5DEE\u5206\u306E\u307F", ICONS.diff)}
      ${button('data-view="overlay"', "\u91CD\u306D\u308B", ICONS.overlay)}
    </div>
    <div class="segments icons" id="viewer-zoom" role="group" aria-label="\u500D\u7387">
      ${button('data-zoom="fit"', "\u5E45\u306B\u5408\u308F\u305B\u308B", ICONS.fit)}
      ${button('data-zoom="1"', "100%", "1\xD7")}
      ${button('data-zoom="2"', "200%", "2\xD7")}
    </div>
    <div class="segments icons">
      ${button('id="viewer-previous"', "\u524D\u306E\u753B\u50CF\uFF08\u2190\uFF09", ICONS.previous)}
      ${button('id="viewer-next"', "\u6B21\u306E\u753B\u50CF\uFF08\u2192\uFF09", ICONS.next)}
    </div>
    ${button('class="viewer-close" id="viewer-close"', "\u9589\u3058\u308B\uFF08Esc\uFF09", ICONS.close)}
  </div>
  <div class="viewer-canvas" id="viewer-canvas" tabindex="0" role="region" aria-label="\u753B\u50CF">
    <div class="viewer-stage" id="viewer-stage">
      <img data-layer="base" alt="\u5909\u66F4\u524D">
      <img data-layer="head" alt="\u5909\u66F4\u5F8C">
      <img data-layer="diff" alt="">
    </div>
  </div>
  <div id="viewer-fade">${fadeSlider()}</div>
</dialog>
`;
var clientScript = (dateFormat) => `
{
document.getElementById('app').dataset.started = ''
document.documentElement.classList.add('ready')
const time = document.querySelector('time')
time.textContent = new Date(time.dateTime).toLocaleString('ja-JP', ${JSON.stringify(dateFormat)})
const syncNav = () => {
  const nav = document.getElementById('nav')
  if (!nav) return
  document.documentElement.style.setProperty('--header', document.querySelector('header').offsetHeight + 'px')
  document.querySelector('.nav-toggle').setAttribute('aria-expanded', String(getComputedStyle(nav).display !== 'none'))
}
syncNav()
window.addEventListener('resize', syncNav)
new ResizeObserver(syncNav).observe(document.querySelector('header'))

const VIEWS_BY_STATUS = { changed: ['base', 'head', 'diff', 'overlay'], added: ['head'], removed: ['base'] }
const LAYERS_BY_VIEW = { base: ['base'], head: ['head'], diff: ['head', 'diff'], overlay: ['base', 'head'] }
const find = (id) => document.getElementById(id)
const variants = [...document.querySelectorAll('.variant')]
const neighbor = (step) => {
  const visible = variants.filter((variant) => variant.checkVisibility())
  return variants.indexOf(visible[visible.indexOf(variants[state.index]) + step])
}
const dialog = find('viewer')
const canvas = find('viewer-canvas')
const stage = find('viewer-stage')
const fade = find('viewer-fade')
const layers = [...stage.querySelectorAll('img')]
const state = { index: undefined, view: 'head', zoom: 'fit', opener: undefined, leaving: false, restoring: false, pressedOutside: false }
const inLocalPage = /^\\/runs\\/[^/]+\\/report$/.test(location.pathname)
const usesHistory = inLocalPage || window === parent
const tellPage = (viewer) => inLocalPage && parent.postMessage({ viewer }, '*')

const viewsOf = () => VIEWS_BY_STATUS[variants[state.index].dataset.status]

const press = (group, name, value) => {
  for (const button of find(group).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset[name] === value))
  }
}

const resize = () => {
  const loaded = layers.filter((image) => image.getAttribute('src') && image.naturalWidth > 0)
  if (loaded.length === 0) return
  const width = Math.max(...loaded.map((image) => image.naturalWidth))
  const height = Math.max(...loaded.map((image) => image.naturalHeight))
  const padding = getComputedStyle(canvas)
  const available = canvas.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight)
  const scale = state.zoom === 'fit' ? Math.min(1, available / width) : Number(state.zoom)
  for (const image of loaded) image.style.width = image.naturalWidth * scale + 'px'
  stage.style.width = width * scale + 'px'
  stage.style.height = height * scale + 'px'
}

const setView = (view) => {
  state.view = view
  const overlay = view === 'overlay'
  for (const image of layers) image.hidden = !LAYERS_BY_VIEW[view].includes(image.dataset.layer)
  fade.hidden = !overlay
  layers[1].style.opacity = overlay ? fade.querySelector('input').value / 100 : 1
  press('viewer-views', 'view', view)
}

const setZoom = (zoom) => {
  const x = (canvas.scrollLeft + canvas.clientWidth / 2) / canvas.scrollWidth
  const y = (canvas.scrollTop + canvas.clientHeight / 2) / canvas.scrollHeight
  state.zoom = zoom
  press('viewer-zoom', 'zoom', zoom)
  resize()
  canvas.scrollTo(x * canvas.scrollWidth - canvas.clientWidth / 2, y * canvas.scrollHeight - canvas.clientHeight / 2)
}

const show = (index, requested) => {
  const focused = document.activeElement
  const variant = variants[index]
  state.index = index
  const views = viewsOf()
  const size = document.createElement('span')
  size.textContent = variant.querySelector('.variant-name b').textContent
  find('viewer-title').replaceChildren(variant.closest('.screen').querySelector('h2').textContent, size)
  for (const button of find('viewer-views').children) button.hidden = !views.includes(button.dataset.view)
  find('viewer-previous').disabled = neighbor(-1) < 0
  find('viewer-next').disabled = neighbor(1) < 0
  for (const image of layers) {
    const source = variant.querySelector('img[data-layer="' + image.dataset.layer + '"]')
    image.style.width = ''
    image.removeAttribute('src')
    if (source) image.src = source.src
  }
  setView(views.includes(requested) ? requested : views[0])
  resize()
  canvas.scrollTo(0, 0)
  if (focused.disabled || focused.hidden) canvas.focus({ preventScroll: true })
}

const move = (step) => {
  const next = neighbor(step)
  if (next >= 0) show(next, state.view)
}

const open = (index, view) => {
  dialog.showModal()
  tellPage(true)
  press('viewer-zoom', 'zoom', state.zoom)
  show(index, view)
  canvas.focus()
}

document.querySelector('main').addEventListener('click', (event) => {
  const button = event.target.closest('.zoom')
  if (!button) return
  const variant = button.closest('.variant')
  const mode = variant.querySelector('[type=radio]:checked')?.value ?? 'side'
  open(variants.indexOf(variant), mode === 'side' ? button.dataset.view : mode)
  state.opener = button
  if (usesHistory) history.pushState({ viewer: true }, '')
})

const restoreFocus = () => {
  if (document.activeElement !== document.body) return
  state.restoring = true
  state.opener?.focus({ preventScroll: true })
  state.restoring = false
}

tellPage(false)
if (usesHistory && history.state?.viewer) history.replaceState(null, '')
dialog.addEventListener('close', () => {
  tellPage(false)
  if (!usesHistory || !history.state?.viewer || state.leaving) return
  state.leaving = true
  history.back()
})
window.addEventListener('popstate', (event) => {
  const leaving = state.leaving
  state.leaving = false
  const reopens = !leaving && event.state?.viewer && !dialog.open
  if (reopens && state.index !== undefined) return open(state.index, state.view)
  if (reopens) history.replaceState(null, '')
  if (!leaving && !event.state?.viewer) dialog.close()
  if (!dialog.open) setTimeout(restoreFocus)
})
window.addEventListener('message', ({ source, data }) => {
  if (inLocalPage && source === parent && data?.close === true) dialog.close()
})

dialog.addEventListener('pointerdown', ({ target }) => {
  state.pressedOutside = target === dialog
})
dialog.addEventListener('click', ({ target }) => {
  if (target === dialog && state.pressedOutside) dialog.close()
})

dialog.querySelector('.viewer-bar').addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!button) return
  if (button.id === 'viewer-close') return dialog.close()
  if (button.id === 'viewer-previous') move(-1)
  if (button.id === 'viewer-next') move(1)
  if (button.dataset.view) setView(button.dataset.view)
  if (button.dataset.zoom) setZoom(button.dataset.zoom)
  if (event.detail > 0) canvas.focus({ preventScroll: true })
})

document.querySelector('main').addEventListener('focusin', ({ target, relatedTarget }) => {
  if (state.restoring || dialog.contains(relatedTarget) || !target.matches(':focus-visible')) return
  if (target.getBoundingClientRect().top >= document.querySelector('header').getBoundingClientRect().bottom) return
  target.scrollIntoView({ block: 'start' })
})

window.addEventListener('focus', () => {
  if (dialog.open && document.activeElement === document.body) canvas.focus({ preventScroll: true })
})

fade.addEventListener('input', () => setView('overlay'))

dialog.addEventListener('keydown', (event) => {
  if (event.target.closest('input')) return
  if (event.key === 'ArrowLeft' && canvas.scrollWidth <= canvas.clientWidth) move(-1)
  if (event.key === 'ArrowRight' && canvas.scrollWidth <= canvas.clientWidth) move(1)
  if (event.key !== ' ' || event.target.closest('button')) return
  event.preventDefault()
  if (!event.repeat && viewsOf().length > 1) setView(state.view === 'base' ? 'head' : 'base')
})

document.onkeydown = (event) => {
  const nav = find('nav')
  if (event.key !== 'Escape' || dialog.open || !nav?.checkVisibility()) return
  if (getComputedStyle(nav).position !== 'fixed') return
  const toggle = document.querySelector('.nav-toggle')
  toggle.click()
  toggle.focus()
}

for (const image of layers) image.addEventListener('load', resize)
window.addEventListener('resize', () => dialog.open && resize())
}
`;

// src/thumbnail.ts
var import_pngjs2 = __toESM(require_png(), 1);
var HEIGHT = 108;
var NARROW_WIDTH = 600;
var PIXEL_DENSITY = 2;
var RATIO = { wide: 4 / 3, narrow: 3 / 4 };
var CHANNELS = [0, 1, 2, 3];
function createThumbnail(source) {
  const image = import_pngjs2.PNG.sync.read(source);
  const ratio = ratioOf(image.width);
  const cropped = Math.min(image.height, Math.round(image.width / ratio));
  const scale = Math.min(1, HEIGHT / (image.width / ratio));
  const thumbnail = new import_pngjs2.PNG({
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(cropped * scale))
  });
  const columns = spans(thumbnail.width, image.width);
  const sums = new Float64Array(CHANNELS.length);
  for (const [y, rows] of spans(thumbnail.height, cropped).entries()) {
    for (const [x, column] of columns.entries()) {
      writeAverage(thumbnail, (y * thumbnail.width + x) * 4, { image, columns: column, rows, sums });
    }
  }
  return import_pngjs2.PNG.sync.write(thumbnail);
}
var ratioOf = (width) => width < NARROW_WIDTH ? RATIO.narrow : RATIO.wide;
var thumbnailWidth = (width) => HEIGHT / PIXEL_DENSITY * ratioOf(width);
var spans = (length, total) => Array.from({ length }, (_, index) => {
  const start = Math.floor(index * total / length);
  const size = Math.max(1, Math.floor((index + 1) * total / length) - start);
  return Array.from({ length: size }, (_2, offset) => start + offset);
});
var writeAverage = (target, offset, { image, columns, rows, sums }) => {
  sums.fill(0);
  for (const y of rows) {
    for (const x of columns) {
      const source = (y * image.width + x) * 4;
      for (const channel of CHANNELS) sums[channel] += image.data[source + channel];
    }
  }
  for (const channel of CHANNELS) {
    target.data[offset + channel] = Math.round(sums[channel] / (rows.length * columns.length));
  }
};

// src/report.ts
var LAYERS = [
  {
    name: "base",
    read: ({ baselineDir: baselineDir2 }, key) => readFile2(join5(baselineDir2, `${key}.png`)),
    statuses: ["changed", "removed"]
  },
  {
    name: "head",
    read: ({ currentDir: currentDir2 }, key) => readFile2(join5(currentDir2, `${key}.png`)),
    statuses: ["changed", "added"]
  },
  { name: "diff", read: readDiffImage, statuses: ["changed"] },
  {
    name: "thumbnail",
    read: async ({ baselineDir: baselineDir2, currentDir: currentDir2, report }, key) => {
      const removed = report.comparisons.some((item) => item.key === key && item.status === "removed");
      return createThumbnail(await readFile2(join5(removed ? baselineDir2 : currentDir2, `${key}.png`)));
    },
    statuses: ["changed", "added", "removed"]
  }
];
async function readDiffImage({ report }, key) {
  const image = report.diffImages.get(key);
  if (!image) throw new Error(`\u5DEE\u5206\u753B\u50CF\u304C\u3042\u308A\u307E\u305B\u3093: ${key}`);
  return image;
}
async function readImages(input, shown) {
  const entries = await Promise.all(
    LAYERS.flatMap(
      (layer) => shown.filter((comparison) => layer.statuses.includes(comparison.status)).map(async ({ key }) => {
        const image = await layer.read(input, key);
        return [`${layer.name}/${key}`, `data:image/png;base64,${image.toString("base64")}`];
      })
    )
  );
  return Object.fromEntries(entries);
}
async function renderReport(input) {
  const differences = differencesOf(input.report);
  const shown = differences.slice(0, config.reportLimit);
  const images = await readImages(input, shown);
  return html(input.title, input.report, shown, images, differences.length - shown.length);
}
var fullNameOf = (comparison) => Object.values(nameOf(comparison)).filter(Boolean).join(" ");
var picture = (comparison, images, { layer, caption }) => {
  const size = layer === "base" ? comparison.baselineSize : comparison.currentSize;
  const width = (size?.width ?? comparison.width) / comparison.width * 100;
  const highlight = layer === "head" && comparison.status === "changed" ? `<img class="diff" data-layer="diff" src="${images[`diff/${comparison.key}`]}" alt="">` : "";
  return `<figure>
  <figcaption>${caption}</figcaption>
  <button class="zoom" data-view="${layer}" aria-label="${escapeHtml(`${fullNameOf(comparison)} \u306E${caption}\u3092\u62E1\u5927`)}">
    <img data-layer="${layer}" style="width:${width}%" src="${images[`${layer}/${comparison.key}`]}" alt="">${highlight}
  </button>
</figure>`;
};
var PICTURES2 = {
  changed: [
    { layer: "base", caption: "\u5909\u66F4\u524D" },
    { layer: "head", caption: "\u5909\u66F4\u5F8C" }
  ],
  added: [{ layer: "head", caption: "\u5909\u66F4\u5F8C" }],
  removed: [{ layer: "base", caption: "\u5909\u66F4\u524D" }],
  unchanged: []
};
var FLAT_RATIO = 3;
var isFlat = ({ width, height }) => width / height >= FLAT_RATIO;
var labelOf = (name) => name.replaceAll("__", " \xB7 ");
var anchorOf = ({ key }) => `image-${encodeURIComponent(key)}`;
var MODES = [
  {
    value: "side",
    label: "\u4E26\u3079\u308B",
    icon: ICONS.side
  },
  {
    value: "diff",
    label: "\u5DEE\u5206\u306E\u307F",
    icon: ICONS.diff
  },
  {
    value: "overlay",
    label: "\u91CD\u306D\u308B",
    icon: ICONS.overlay
  }
];
var FADE = `this.closest('.variant').style.setProperty('--fade', this.value / 100)`;
var modeSwitch = (comparison) => `
${fadeSlider(`oninput="${escapeHtml(FADE)}"`)}
<div class="segments icons" role="radiogroup" aria-label="${escapeHtml(`${fullNameOf(comparison)} \u306E\u8868\u793A`)}">${MODES.map(
  ({ value, label, icon: icon2 }) => `<label title="${label}"><input type="radio" name="mode-${escapeHtml(anchorOf(comparison))}" value="${value}" aria-label="${label}"${value === "side" ? " checked" : ""}><span>${icon2}</span></label>`
).join("")}</div>`;
var variant2 = (comparison, images) => `
<div class="variant${isFlat(comparison) ? " flat" : ""}" id="${escapeHtml(anchorOf(comparison))}" tabindex="-1" data-key="${escapeHtml(comparison.key)}" data-status="${comparison.status}">
  <div class="variant-bar">
    <p class="variant-name"><b>${escapeHtml(labelOf(nameOf(comparison).size))}</b><span>${describeChange(comparison)}</span></p>
    ${comparison.status === "changed" ? modeSwitch(comparison) : ""}
  </div>
  <div class="pictures" style="--picture:${comparison.width}px">${PICTURES2[comparison.status].map((side) => picture(comparison, images, side)).join("")}</div>
</div>`;
var section = ({ name, variants }, images) => `
<section class="screen">
  <h2>${escapeHtml(name)}</h2>
  ${variants.map((comparison) => variant2(comparison, images)).join("")}
</section>`;
var TOGGLE_NAV = `
const header = document.querySelector('header')
document.documentElement.style.setProperty('--header', header.offsetHeight + 'px')
document.body.classList.toggle('nav-toggled')
this.setAttribute('aria-expanded', String(getComputedStyle(document.getElementById('nav')).display !== 'none'))`;
var JUMP = `
const target = event.target.closest('[data-jump]')
if (target) {
  if (getComputedStyle(this).position === 'fixed') document.querySelector('.nav-toggle').click()
  this.querySelector('[aria-current]')?.removeAttribute('aria-current')
  target.setAttribute('aria-current', 'true')
  const image = document.getElementById(target.dataset.jump)
  const destination = image.previousElementSibling.matches('h2') ? image.parentElement : image
  destination.style.scrollMarginTop = destination === image ? '8px' : '-16px'
  image.focus({ preventScroll: true })
  destination.scrollIntoView()
}`;
var NAV_TOGGLE = `
<button class="nav-toggle" aria-label="\u753B\u9762\u306E\u4E00\u89A7" title="\u753B\u9762\u306E\u4E00\u89A7" aria-expanded="true" aria-controls="nav" onclick="${escapeHtml(TOGGLE_NAV)}">
  ${ICONS.menu}
</button>`;
var navState = (comparison) => {
  if (comparison.status === "added") return { text: "\u8FFD\u52A0", attribute: ' class="added"' };
  if (comparison.status === "removed") return { text: "\u524A\u9664", attribute: ' class="removed"' };
  const text = percent(comparison.diffRatio);
  return { text, attribute: comparison.diffRatio < 0.01 ? " hidden" : "" };
};
var navItem = (comparison, label, images) => {
  const { text, attribute } = navState(comparison);
  return `<li data-status="${comparison.status}"${isFlat(comparison) ? ' class="flat"' : ""}><button aria-label="${escapeHtml(`${fullNameOf(comparison)} ${text}`)}" data-jump="${escapeHtml(anchorOf(comparison))}"><i><img style="width:${thumbnailWidth(comparison.width)}px" src="${images[`thumbnail/${comparison.key}`]}" alt=""></i><span class="nav-text"><b>${escapeHtml(labelOf(label))}</b><span${attribute}>${text}</span></span></button></li>`;
};
var navScreen = ({ name, variants }, images) => variants.length === 1 && nameOf(variants[0]).size === "" ? navItem(variants[0], name, images) : `<li><p>${escapeHtml(name)}</p><ul>${variants.map((comparison) => navItem(comparison, nameOf(comparison).size || name, images)).join("")}</ul></li>`;
var navigation = (screens, images) => `
<nav id="nav" aria-label="\u753B\u9762\u306E\u4E00\u89A7" onclick="${escapeHtml(JUMP)}">
  <ul>${screens.map((screen) => navScreen(screen, images)).join("")}</ul>
</nav>`;
var FILTERS = [
  { value: "all", label: "\u3059\u3079\u3066" },
  { value: "changed", label: "\u5909\u66F4" },
  { value: "added", label: "\u8FFD\u52A0" },
  { value: "removed", label: "\u524A\u9664" }
];
var filterSwitch = (shown) => {
  const countOf = (value) => value === "all" ? shown.length : shown.filter(({ status }) => status === value).length;
  const filters = FILTERS.filter(({ value }) => countOf(value) > 0);
  if (filters.length <= 2) return "";
  return `<div class="segments" role="radiogroup" aria-label="\u7D5E\u308A\u8FBC\u307F">${filters.map(
    ({ value, label }) => `<label title="${label}"><input type="radio" name="filter" value="${value}" aria-label="${label} ${countOf(value)}"${value === "all" ? " checked" : ""}><span class="filter ${value}">${ICONS[value]}<small>${countOf(value)}</small></span></label>`
  ).join("")}</div>`;
};
var unchangedList = (comparisons) => {
  const screens = groupByScreen(comparisons.filter(({ status }) => status === "unchanged"));
  if (screens.length === 0) return "";
  const items = screens.map(({ name, variants }) => {
    const sizes = variants.map((comparison) => nameOf(comparison).size).filter(Boolean);
    return `<li>${escapeHtml(name)}${sizes.length > 0 ? `<span>${escapeHtml(sizes.join("\u30FB"))}</span>` : ""}</li>`;
  });
  return `<details class="unchanged"><summary>\u5909\u308F\u3089\u306A\u304B\u3063\u305F\u753B\u9762</summary><ul>${items.join("")}</ul></details>`;
};
var DATE_FORMAT = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short"
};
var createdAt = ({ generatedAt }) => `<time datetime="${generatedAt}">${new Date(generatedAt).toLocaleString("ja-JP", DATE_FORMAT)}</time> \u306B\u4F5C\u6210`;
var summary = ({ total, unchanged }) => unchanged === total ? `${total} \u679A\u3059\u3079\u3066\u3001\u5909\u66F4\u524D\u3068\u540C\u3058\u3067\u3059` : `${total - unchanged} / ${total} \u679A\u306B\u5909\u66F4`;
var START_INERT_SCRIPT = `
const inert = document.getElementById('app')
if (!('started' in inert.dataset)) {
  const script = document.createElement('script')
  script.id = 'app'
  script.textContent = inert.textContent
  inert.replaceWith(script)
}
this.remove()`;
var html = (title, report, shown, images, omitted) => {
  const screens = groupByScreen(shown);
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  ${screens.length > 0 ? NAV_TOGGLE : ""}
  <div class="title">
    <h1 id="title">${escapeHtml(title)}</h1>
    <div class="summary">
      <p>${summary(report)}${omitted > 0 ? `\uFF08\u8868\u793A\u306E\u4E0A\u9650\u3092\u8D85\u3048\u305F ${omitted} \u679A\u306F\u7701\u7565\uFF09` : ""}<span class="created"> \xB7 ${createdAt(report)}</span></p>
      ${shown.length > 0 ? filterSwitch(shown) : ""}
    </div>
  </div>
</header>
<div class="layout">
${screens.length > 0 ? navigation(screens, images) : ""}
<main>
  ${screens.map((screen) => section(screen, images)).join("")}
  ${unchangedList(report.comparisons)}
</main>
</div>
${VIEWER}
<script id="app">${clientScript(DATE_FORMAT)}</script>
<img hidden alt="" src="data:," onerror="${escapeHtml(START_INERT_SCRIPT)}">
</body>
</html>
`;
};

// src/save-run.ts
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmod, lstat, mkdir as mkdir2, readdir as readdir2, readFile as readFile3, rename, rm, writeFile as writeFile2 } from "node:fs/promises";
import { basename, dirname, join as join6, resolve as resolve2 } from "node:path";
import { promisify } from "node:util";
var KEPT_RUNS = 20;
var STALE_AFTER_MS = 24 * 60 * 60 * 1e3;
var DIR_MODE = 448;
var FILE_MODE = 384;
async function saveRun(input) {
  const git = await readGit(input.repoDir);
  const savedAt = (/* @__PURE__ */ new Date()).toISOString();
  const run = {
    version: 1,
    id: `${savedAt.replace(/[-:.]/g, "")}-${randomBytes(4).toString("hex")}`,
    savedAt,
    title: input.title,
    ...git,
    pullRequest: input.pullRequest,
    baseSha: input.baseSha,
    headSha: input.headSha,
    screens: screensOf(input.report)
  };
  const root = resolve2(runsDir());
  await mkdir2(root, { recursive: true, mode: DIR_MODE });
  await chmod(root, DIR_MODE);
  const staging = join6(root, `.tmp-${run.id}`);
  const destination = join6(root, run.id);
  try {
    await writeRun(staging, run, input);
    await rename(staging, destination);
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
  await prune(root, run);
  return destination;
}
async function readGit(repoDir) {
  const git = async (...args) => (await promisify(execFile)("git", ["-C", repoDir, ...args], { env: { ...process.env, LC_ALL: "C" } })).stdout.trim();
  const gitDir = await git("rev-parse", "--path-format=absolute", "--git-common-dir").catch((error) => {
    if (!error.stderr?.includes("not a git repository")) throw error;
    throw new Error(
      `Git \u30EA\u30DD\u30B8\u30C8\u30EA\u3067\u306F\u3042\u308A\u307E\u305B\u3093\uFF08${repoDir}\uFF09\u3002--repo-dir \u3067\u5BFE\u8C61\u306E\u30EA\u30DD\u30B8\u30C8\u30EA\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u6BD4\u8F03\u306F\u6210\u529F\u3057\u3066\u3044\u307E\u3059`,
      { cause: error }
    );
  });
  const branch = await git("branch", "--show-current");
  const origin = await git("config", "--default", "", "--get", "remote.origin.url");
  if (origin === "") return { repository: basename(dirname(gitDir)), identity: gitDir, gitDir, branch };
  const identity = locationOf(origin);
  return { repository: identity.split("/").filter(Boolean).slice(-2).join("/"), identity, gitDir, branch };
}
var locationOf = (origin) => {
  const url = origin.replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/\.git$/, "");
  return url.includes("://") ? url.replace(/^[^:]+:\/\/(?:[^/]*@)?([^/:]*)(?::\d+)?/, "$1") : url.replace(/^(?:[^/]*@)?([^/:]+):\/?/, "$1/");
};
function screensOf(report) {
  const unchanged = report.comparisons.filter(({ status }) => status === "unchanged");
  return [...differencesOf(report), ...unchanged].map((comparison) => {
    const { key, status, diffRatio, diffRegions, baselineSize, currentSize, width, height } = comparison;
    const diffSize = report.diffImages.has(key) ? { width, height } : void 0;
    return { key, status, diffRatio, diffRegions, baselineSize, currentSize, diffSize };
  });
}
async function writeRun(directory, run, input) {
  await mkdir2(directory, { mode: DIR_MODE });
  const write = (name, data) => writeFile2(join6(directory, name), data, { mode: FILE_MODE });
  for (const [side, source] of [["base", input.baselineDir], ["head", input.currentDir]]) {
    await mkdir2(join6(directory, side), { mode: DIR_MODE });
    for (const name of (await readdir2(source)).filter((file) => file.endsWith(".png"))) {
      await write(join6(side, name), await readFile3(join6(source, name)));
    }
  }
  await mkdir2(join6(directory, "diff"), { mode: DIR_MODE });
  for (const [key, image] of input.report.diffImages) {
    await write(join6("diff", `${key}.png`), image);
  }
  await write(REPORT_FILE, await readFile3(input.reportFile));
  await write(RUN_FILE, JSON.stringify(run, null, 2));
}
async function prune(root, saved) {
  const directories = (await readdir2(root, { withFileTypes: true })).filter(
    (entry) => entry.isDirectory() && entry.name !== saved.id && RUN_ID.test(entry.name.replace(/^\.tmp-/, ""))
  );
  const entries = await Promise.all(
    directories.map(async ({ name }) => ({
      path: join6(root, name),
      run: name.startsWith(".tmp-") ? void 0 : await readRun(join6(root, name))
    }))
  );
  const readable = entries.flatMap(({ path, run }) => run ? [{ path, run }] : []);
  const isSuperseded = (run) => run.id < saved.id && run.identity === saved.identity && run.pullRequest === saved.pullRequest && (saved.pullRequest !== void 0 || saved.branch !== "" && run.branch === saved.branch);
  const superseded = readable.filter(({ run }) => isSuperseded(run));
  const overflow = readable.filter(({ run }) => !isSuperseded(run)).sort((a, b) => b.run.savedAt.localeCompare(a.run.savedAt)).slice(KEPT_RUNS - 1);
  const unreadable = await Promise.all(
    entries.filter(({ run }) => !run).map(async ({ path }) => ({ path, stale: await isStale(path) }))
  );
  await Promise.all(
    [...superseded, ...overflow, ...unreadable.filter(({ stale }) => stale)].map(
      ({ path }) => rm(path, { recursive: true, force: true })
    )
  );
}
var isStoredRun = (value) => {
  if (typeof value !== "object" || value === null) return false;
  const { id, identity, branch, savedAt } = value;
  return [id, identity, branch, savedAt].every((field) => typeof field === "string");
};
async function readRun(directory) {
  try {
    const value = JSON.parse(await readFile3(join6(directory, RUN_FILE), "utf8"));
    return isStoredRun(value) ? value : void 0;
  } catch {
    return void 0;
  }
}
async function isStale(path) {
  try {
    return Date.now() - (await lstat(path)).mtimeMs > STALE_AFTER_MS;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

// src/main.ts
var USAGE = `\u4F7F\u3044\u65B9:
  node vrt.mjs --base \u30C7\u30A3\u30EC\u30AF\u30C8\u30EA --head \u30C7\u30A3\u30EC\u30AF\u30C8\u30EA --out \u30D5\u30A1\u30A4\u30EB.html
    [--title \u898B\u51FA\u3057] [--min-diff-pixels ${config.minDiffPixels}] [--color-threshold ${config.colorThreshold}] [--comment \u30C7\u30A3\u30EC\u30AF\u30C8\u30EA]
    [--save --base-sha SHA --head-sha SHA [--pr \u756A\u53F7] [--repo-dir \u30C7\u30A3\u30EC\u30AF\u30C8\u30EA] [--open]]

  2 \u3064\u306E\u30C7\u30A3\u30EC\u30AF\u30C8\u30EA\u306E\u540C\u3058\u540D\u524D\u306E PNG \u3092\u6BD4\u3079\u3001\u5DEE\u5206\u306E\u3042\u308B\u753B\u9762\u3060\u3051\u3092 1 \u30D5\u30A1\u30A4\u30EB\u306E HTML \u306B\u307E\u3068\u3081\u308B\u3002
  \u6A19\u6E96\u51FA\u529B\u306F\u8981\u7D04\u3060\u3051\u3002\u753B\u50CF\u3092\u958B\u304B\u305A\u306B\u3001\u3069\u306E\u753B\u9762\u304C\u3069\u308C\u3060\u3051\u5909\u308F\u3063\u305F\u304B\u3092\u5224\u65AD\u3067\u304D\u308B

  \u6BD4\u3079\u308B\u306E\u306F\u76F4\u4E0B\u306E .png \u3060\u3051\u3002\u30B5\u30D6\u30C7\u30A3\u30EC\u30AF\u30C8\u30EA\u306E\u753B\u50CF\u3084 .PNG \u304C\u3042\u308C\u3070\u5931\u6557\u306B\u3059\u308B
  \u8272\u306F\u65E2\u5B9A\u3067\u306F\u5C11\u3057\u3067\u3082\u9055\u3048\u3070\u5DEE\u5206\u306B\u6570\u3048\u308B\u3002\u30B5\u30A4\u30BA\u306E\u5909\u5316\u306F\u3001\u753B\u7D20\u6570\u306B\u304B\u304B\u308F\u3089\u305A\u5909\u66F4\u306B\u6570\u3048\u308B
  --min-diff-pixels: \u3053\u306E\u753B\u7D20\u6570\u4EE5\u4E0B\u306E\u5DEE\u5206\u306F\u3001\u63CF\u753B\u306E\u63FA\u3089\u304E\u3068\u3057\u3066\u5909\u66F4\u306B\u6570\u3048\u306A\u3044
  --color-threshold: \u7121\u8996\u3059\u308B\u8272\u306E\u5DEE\uFF080\u301C1\uFF09\u3002\u63CF\u753B\u306E\u63FA\u3089\u304E\u3067\u8272\u304C\u308F\u305A\u304B\u306B\u5909\u308F\u308B\u74B0\u5883\u3067\u4E0A\u3052\u308B
  --out \u306B\u524D\u56DE\u306E\u30D5\u30A1\u30A4\u30EB\u304C\u3042\u308C\u3070\u3001\u6BD4\u8F03\u306E\u524D\u306B\u6D88\u3059\uFF08\u5931\u6557\u6642\u306B\u53E4\u3044\u7D50\u679C\u3092\u6B8B\u3055\u306A\u3044\uFF09
  --comment: PR \u30B3\u30E1\u30F3\u30C8\u306E\u672C\u6587 comment.md \u3068\u753B\u50CF\u3092\u66F8\u304D\u51FA\u3059\u3002\u7A7A\u3067\u306A\u3044\u30C7\u30A3\u30EC\u30AF\u30C8\u30EA\u306A\u3089\u5931\u6557\u306B\u3059\u308B
  --save: \u7D50\u679C\u3092\u4FDD\u5B58\u3059\u308B\uFF08$GITHUB_VRT_STATE_DIR/runs\u3001
    $XDG_STATE_HOME/github-vrt/runs\u3001~/.local/state/github-vrt/runs \u306E\u9806\u306B\u6C7A\u3081\u308B\uFF09\u3002\u540C\u3058 PR \u304B\u30D6\u30E9\u30F3\u30C1\u306E
    \u524D\u56DE\u5206\u3068\u3001\u65B0\u3057\u3044\u9806\u3067 20 \u4EF6\u3092\u8D85\u3048\u308B\u5206\u306F\u6D88\u3059\u3002\u4FDD\u5B58\u306B\u5931\u6557\u3057\u3066\u3082\u7D42\u4E86\u30B3\u30FC\u30C9\u306F\u5909\u3048\u306A\u3044
  --base-sha\u30FB--head-sha: \u6BD4\u3079\u305F\u30B3\u30DF\u30C3\u30C8\uFF087\u301C40 \u6841\u306E 16 \u9032\uFF09\u3002--save \u3067\u306F\u5FC5\u9808
  --pr: PR \u756A\u53F7\u3002--repo-dir: \u5BFE\u8C61\u306E\u30EA\u30DD\u30B8\u30C8\u30EA\uFF08\u65E2\u5B9A\u306F\u30AB\u30EC\u30F3\u30C8\uFF09
  --open: \u4FDD\u5B58\u3057\u305F\u6BD4\u8F03\u3092\u30D6\u30E9\u30A6\u30B6\u306E\u4E00\u89A7\u753B\u9762\u306B\u51FA\u3059\u3002--save \u304C\u5FC5\u9808\u3002\u753B\u9762\u3092\u958B\u3044\u3066\u3044\u308C\u3070\u65B0\u7740\u304C\u51FA\u3066\u3001
    \u7121\u3051\u308C\u3070\u65E2\u5B9A\u306E\u30D6\u30E9\u30A6\u30B6\u3067\u958B\u304F\uFF08GITHUB_VRT_BROWSER \u3067\u3001\u958B\u304F\u306E\u306B\u4F7F\u3046\u5B9F\u884C\u30D5\u30A1\u30A4\u30EB\u3092\u6307\u5B9A\u3067\u304D\u308B\uFF09\u3002
    CI \u3068 SSH \u306E\u63A5\u7D9A\u5148\u3067\u306F\u3001GITHUB_VRT_BROWSER \u304C\u7121\u3051\u308C\u3070\u4F55\u3082\u8868\u793A\u3057\u306A\u3044\u3002\u8868\u793A\u306B\u5931\u6557\u3057\u3066\u3082\u7D42\u4E86\u30B3\u30FC\u30C9\u306F\u5909\u3048\u306A\u3044
  PR \u3078\u8F09\u305B\u308B: gh pr-artifact publish <PR> '\u30D5\u30A1\u30A4\u30EB.html#VRT'`;
var STATUS_LABELS = { changed: "\u5909\u66F4", added: "\u8FFD\u52A0", removed: "\u524A\u9664", unchanged: "\u4E00\u81F4" };
var fail = (message) => {
  console.error(message);
  process.exit(1);
};
var describe = ({ key, status, diffPixels, diffRatio, sizeChanged }) => {
  const amount = status === "changed" ? ` ${(diffRatio * 100).toFixed(2)}% (${diffPixels}px)` : "";
  return `  ${STATUS_LABELS[status]} ${key}${amount}${sizeChanged ? " \u30B5\u30A4\u30BA\u5909\u5316\u3042\u308A" : ""}`;
};
var messageOf = (error) => error instanceof Error ? error.message : String(error);
var trySave = async (input) => {
  try {
    const destination = await saveRun(input);
    console.log(`\u4FDD\u5B58: ${destination}`);
    return destination;
  } catch (error) {
    console.error(`\u4FDD\u5B58\u306B\u5931\u6557: ${messageOf(error)}`);
    return void 0;
  }
};
var tryOpen = async (destination) => {
  try {
    await openRun(basename2(destination));
  } catch (error) {
    console.error(`\u8868\u793A\u306B\u5931\u6557: ${messageOf(error)}`);
  }
};
var parseSaveOptions = ({
  pr,
  "base-sha": baseSha,
  "head-sha": headSha,
  "repo-dir": repoDir
}) => {
  if (pr !== void 0 && !/^\d+$/.test(pr)) fail("--pr \u306F\u6570\u5B57\u3067\u6307\u5B9A\u3059\u308B");
  const sha = (name, value = "") => /^[0-9a-f]{7,40}$/i.test(value) ? value : fail(`${name} \u306F 7\u301C40 \u6841\u306E 16 \u9032\u3067\u6307\u5B9A\u3059\u308B`);
  return {
    pullRequest: pr === void 0 ? void 0 : Number(pr),
    baseSha: sha("--base-sha", baseSha),
    headSha: sha("--head-sha", headSha),
    repoDir: resolve3(repoDir ?? ".")
  };
};
var { values } = parseArgs({
  options: {
    base: { type: "string" },
    head: { type: "string" },
    out: { type: "string" },
    comment: { type: "string" },
    title: { type: "string", default: "VRT" },
    "min-diff-pixels": { type: "string", default: String(config.minDiffPixels) },
    "color-threshold": { type: "string", default: String(config.colorThreshold) },
    help: { type: "boolean", default: false },
    save: { type: "boolean", default: false },
    open: { type: "boolean", default: false },
    pr: { type: "string" },
    "base-sha": { type: "string" },
    "head-sha": { type: "string" },
    "repo-dir": { type: "string" }
  }
});
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
var baselineDir = resolve3(values.base ?? fail(USAGE));
var currentDir = resolve3(values.head ?? fail(USAGE));
var outFile = resolve3(values.out ?? fail(USAGE));
await rm2(outFile, { force: true });
var commentDir = values.comment === void 0 ? void 0 : resolve3(values.comment);
if (commentDir && existsSync(commentDir) && (await readdir3(commentDir)).length > 0) {
  fail(`--comment \u306E\u30C7\u30A3\u30EC\u30AF\u30C8\u30EA\u304C\u7A7A\u3067\u306A\u3044: ${commentDir}`);
}
var minDiffPixels = Number(values["min-diff-pixels"]);
if (!(minDiffPixels >= 0)) fail("--min-diff-pixels \u306F 0 \u4EE5\u4E0A\u306E\u6570\u3067\u6307\u5B9A\u3059\u308B");
var colorThreshold = Number(values["color-threshold"]);
if (!(colorThreshold >= 0 && colorThreshold <= 1)) fail("--color-threshold \u306F 0 \u4EE5\u4E0A 1 \u4EE5\u4E0B\u306E\u6570\u3067\u6307\u5B9A\u3059\u308B");
if (values.open && !values.save) fail("--open \u306F --save \u3068\u4E00\u7DD2\u306B\u6307\u5B9A\u3059\u308B");
var saveOptions = values.save ? parseSaveOptions(values) : void 0;
for (const dir of [baselineDir, currentDir]) {
  if (!existsSync(dir)) fail(`\u30C7\u30A3\u30EC\u30AF\u30C8\u30EA\u304C\u7121\u3044: ${dir}`);
}
try {
  const report = await compareAll({ baselineDir, currentDir, minDiffPixels, colorThreshold });
  const html2 = await renderReport({ report, baselineDir, currentDir, title: values.title });
  await mkdir3(dirname2(outFile), { recursive: true });
  await writeFile3(outFile, html2);
  if (commentDir) await writeComment({ report, baselineDir, currentDir, outDir: commentDir });
  const differences = differencesOf(report);
  const omitted = (limit, place) => differences.length > limit ? [`  ${place}\u3067\u306F ${differences.length - limit} \u4EF6\u3092\u7701\u7565`] : [];
  console.log(
    [
      `${report.total} \u753B\u9762\u4E2D \u5909\u66F4 ${report.changed}\u30FB\u8FFD\u52A0 ${report.added}\u30FB\u524A\u9664 ${report.removed}\u30FB\u4E00\u81F4 ${report.unchanged}`,
      ...differences.slice(0, config.summaryLimit).map(describe),
      ...omitted(config.summaryLimit, "\u3053\u306E\u4E00\u89A7"),
      ...omitted(config.reportLimit, "\u30EC\u30DD\u30FC\u30C8"),
      `\u30EC\u30DD\u30FC\u30C8: ${outFile}\uFF08${(Buffer.byteLength(html2) / 1024 / 1024).toFixed(1)}MB\uFF09`
    ].join("\n")
  );
  if (saveOptions) {
    const input = { ...saveOptions, report, baselineDir, currentDir, reportFile: outFile, title: values.title };
    const destination = await trySave(input);
    if (destination && values.open) await tryOpen(destination);
  }
} catch (error) {
  console.error(`\u6BD4\u8F03\u306B\u5931\u6557: ${messageOf(error)}`);
  process.exitCode = 1;
}
