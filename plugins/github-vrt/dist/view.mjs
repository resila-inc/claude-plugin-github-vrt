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
      let entries2 = Math.floor(data.length / 3);
      for (let i = 0; i < entries2; i++) {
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
    var parse2 = require_parser_sync();
    var pack = require_packer_sync();
    exports.read = function(buffer, options) {
      return parse2(buffer, options || {});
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
    var PNG2 = exports.PNG = function(options) {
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
    util.inherits(PNG2, Stream);
    PNG2.sync = PNGSync;
    PNG2.prototype.pack = function() {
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
    PNG2.prototype.parse = function(data, callback) {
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
    PNG2.prototype.write = function(data) {
      this._parser.write(data);
      return true;
    };
    PNG2.prototype.end = function(data) {
      this._parser.end(data);
    };
    PNG2.prototype._metadata = function(metadata) {
      this.width = metadata.width;
      this.height = metadata.height;
      this.emit("metadata", metadata);
    };
    PNG2.prototype._gamma = function(gamma) {
      this.gamma = gamma;
    };
    PNG2.prototype._handleClose = function() {
      if (!this._parser.writable && !this._packer.readable) {
        this.emit("close");
      }
    };
    PNG2.bitblt = function(src, dst, srcX, srcY, width, height, deltaX, deltaY) {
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
    PNG2.prototype.bitblt = function(dst, srcX, srcY, width, height, deltaX, deltaY) {
      PNG2.bitblt(this, dst, srcX, srcY, width, height, deltaX, deltaY);
      return this;
    };
    PNG2.adjustGamma = function(src) {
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
    PNG2.prototype.adjustGamma = function() {
      PNG2.adjustGamma(this);
    };
  }
});

// src/view.ts
var import_pngjs = __toESM(require_png(), 1);
import { spawn, spawnSync as spawnSync3 } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync as readFileSync2, rmSync, writeFileSync as writeFileSync2 } from "node:fs";
import { tmpdir } from "node:os";
import { join as join4 } from "node:path";

// src/list-runs.ts
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join as join2 } from "node:path";

// src/run.ts
import { homedir } from "node:os";
import { join } from "node:path";
var RUN_FILE = "run.json";
var REPORT_FILE = "report.html";
var runsDir = (env = process.env) => join(
  env.GITHUB_VRT_STATE_DIR || join(env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "github-vrt"),
  "runs"
);

// src/list-runs.ts
var STATUSES = ["unchanged", "changed", "added", "removed"];
var SHA = /^[0-9a-f]{7,40}$/i;
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isSize = (value) => value === void 0 || isRecord(value) && [value.width, value.height].every((length) => Number.isInteger(length) && Number(length) > 0);
var isScreen = (value) => isRecord(value) && typeof value.key === "string" && STATUSES.includes(value.status) && typeof value.diffRatio === "number" && Array.isArray(value.diffRegions) && value.diffRegions.every((region) => typeof region === "number") && [value.baselineSize, value.currentSize, value.diffSize].every(isSize);
var problemOf = (value) => {
  if (!isRecord(value) || value.version !== 1) return "\u4FDD\u5B58\u5F62\u5F0F\u306E\u7248\u304C\u9055\u3044\u307E\u3059";
  const strings = ["id", "savedAt", "title", "repository", "identity", "gitDir", "branch", "baseSha", "headSha"];
  const invalid = `${RUN_FILE} \u306E\u5185\u5BB9\u304C\u4E0D\u6B63\u3067\u3059`;
  if (!strings.every((name) => typeof value[name] === "string")) return invalid;
  if (value.pullRequest !== void 0 && typeof value.pullRequest !== "number") return invalid;
  if (!Array.isArray(value.screens) || !value.screens.every(isScreen)) return invalid;
  if (value.screens.some(({ key }) => /[/\\]/.test(key))) return "\u753B\u9762\u540D\u306B / \u304C\u5165\u3063\u3066\u3044\u307E\u3059";
  if (![value.baseSha, value.headSha].every((sha) => SHA.test(String(sha)))) return "\u30B3\u30DF\u30C3\u30C8\u306E SHA \u304C\u4E0D\u6B63\u3067\u3059";
  return void 0;
};
var readEntry = (dir) => {
  try {
    const value = JSON.parse(readFileSync(join2(dir, RUN_FILE), "utf8"));
    const error = problemOf(value);
    return error ? { dir, error } : { dir, run: value };
  } catch (error) {
    const missing = error.code === "ENOENT";
    return { dir, error: `${RUN_FILE} ${missing ? "\u304C\u3042\u308A\u307E\u305B\u3093" : "\u3092\u8AAD\u3081\u307E\u305B\u3093"}` };
  }
};
var directoriesIn = (root) => {
  try {
    return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((entry) => join2(root, entry.name));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
};
var savedAtOf = (entry) => "run" in entry ? entry.run.savedAt : "";
var listRuns = () => directoriesIn(runsDir()).map(readEntry).sort((a, b) => Number("error" in a) - Number("error" in b) || savedAtOf(b).localeCompare(savedAtOf(a)));
var git = (...args) => {
  const { status, stdout } = spawnSync("git", args, { encoding: "utf8" });
  return status === 0 ? stdout.trim() : void 0;
};
var initialIndex = (entries2) => {
  const gitDir = git("rev-parse", "--path-format=absolute", "--git-common-dir");
  if (!gitDir) return 0;
  const branch = git("branch", "--show-current");
  const sameRepository = (entry) => "run" in entry && entry.run.gitDir === gitDir;
  const sameBranch = entries2.findIndex((entry) => sameRepository(entry) && "run" in entry && entry.run.branch === branch);
  return sameBranch >= 0 ? sameBranch : Math.max(0, entries2.findIndex(sameRepository));
};

// src/terminal.ts
import { spawnSync as spawnSync2 } from "node:child_process";
import { writeFileSync, writeSync } from "node:fs";
import { join as join3 } from "node:path";
var TILE_ROWS = 8;
var STAMP_BITS = 24;
var WRITE_WAIT_MS = 2;
var WRITE_WAIT_LIMIT = 2500;
var PROBE_TIMEOUT_MS = 1500;
var PROBE_ID = 31;
var WINSIZE_REQUEST = { darwin: "0x40087468", linux: "0x5413" };
var clean = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
var widthOf = (char) => {
  if (/[\p{Mn}\p{Me}\u200b-\u200f]/u.test(char)) return 0;
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1f64f}\u{1f900}-\u{1f9ff}\u{20000}-\u{3fffd}]/u.test(
    char
  ) ? 2 : 1;
};
var fit = (text, width) => {
  const fitted = [...clean(text)].reduce(
    (line, char) => line.full || line.used + widthOf(char) > width ? { ...line, full: true } : { text: line.text + char, used: line.used + widthOf(char), full: false },
    { text: "", used: 0, full: false }
  );
  return fitted.text + " ".repeat(Math.max(0, width - fitted.used));
};
var at = (row, col) => `\x1B[${row};${col}H`;
var graphics = (control, payload = "") => `\x1B_G${control}${payload ? `;${payload}` : ""}\x1B\\`;
var pathPayload = (path) => Buffer.from(path).toString("base64");
var transmit = (id, width, height, path) => graphics(`a=t,t=f,f=32,s=${width},v=${height},i=${id},q=2`, pathPayload(path));
var place = (id, { width, cols, tilePx, from, to, row }, top, left) => {
  const y = Math.round(from * tilePx / TILE_ROWS);
  const h = Math.round(to * tilePx / TILE_ROWS) - y;
  return at(top + row, left) + graphics(`a=p,i=${id},p=1,x=0,y=${y},w=${width},h=${h},c=${cols},r=${to - from},C=1,q=2`);
};
var tilesOf = ({ side, width, height, cols, rowPx, shrink }, scroll2, rows) => {
  const total = Math.ceil(height / rowPx);
  const top = Math.min(Math.round(scroll2 / rowPx), total);
  const bottom = Math.min(top + rows, total);
  const first = Math.floor(top / TILE_ROWS);
  return Array.from({ length: Math.max(0, Math.ceil(bottom / TILE_ROWS) - first) }, (_, offset) => {
    const index = first + offset;
    const startRow = index * TILE_ROWS;
    const startPx = Math.round(startRow * rowPx);
    const sourcePx = Math.round((startRow + TILE_ROWS) * rowPx) - startPx;
    const from = Math.max(top, startRow) - startRow;
    const to = Math.min(bottom, startRow + TILE_ROWS) - startRow;
    return {
      key: `${side}:${cols}:${shrink}:${index}`,
      width: Math.floor(width / shrink),
      tilePx: Math.max(1, Math.round(sourcePx / shrink)),
      sourceWidth: width,
      startPx,
      sourcePx,
      shrink,
      cols,
      from,
      to,
      row: startRow + from - top
    };
  });
};
var stamp = (pixels, id) => Array.from({ length: STAMP_BITS }, (_, bit) => bit).forEach((bit) => {
  const offset = Math.floor(bit / 3) * 4 + bit % 3;
  pixels[offset] = pixels[offset] & 254 | id >> bit & 1;
});
var shrunk = (source, { width, tilePx, sourcePx, sourceWidth, shrink }) => {
  const pixels = Buffer.alloc(width * tilePx * 4);
  const area = shrink * shrink;
  const offsets = Array.from({ length: area }, (_, i) => (Math.floor(i / shrink) * sourceWidth + i % shrink) * 4);
  pixels.forEach((_, index) => {
    const pixel = index >> 2;
    const row = Math.min(sourcePx - shrink, Math.floor(Math.floor(pixel / width) * sourcePx / tilePx));
    const origin = (Math.max(0, row) * sourceWidth + pixel % width * shrink) * 4 + (index & 3);
    pixels[index] = Math.round(offsets.reduce((sum, offset) => sum + (source[origin + offset] ?? 0), 0) / area);
  });
  return pixels;
};
var tilePixels = (data, tile, id) => {
  const { sourceWidth, startPx, sourcePx } = tile;
  const source = Buffer.alloc(sourceWidth * sourcePx * 4);
  data.copy(source, 0, startPx * sourceWidth * 4, (startPx + sourcePx) * sourceWidth * 4);
  const pixels = tile.shrink === 1 ? source : shrunk(source, tile);
  stamp(pixels, id);
  return pixels;
};
var write = (text) => {
  const bytes = Buffer.from(text);
  const wait = new Int32Array(new SharedArrayBuffer(4));
  const cursor = { offset: 0, waited: 0 };
  while (cursor.offset < bytes.length && cursor.waited < WRITE_WAIT_LIMIT) {
    try {
      cursor.offset += writeSync(1, bytes, cursor.offset);
      cursor.waited = 0;
    } catch (error) {
      if (error.code !== "EAGAIN") return;
      cursor.waited += 1;
      Atomics.wait(wait, 0, 0, WRITE_WAIT_MS);
    }
  }
};
var cellFromKernel = () => {
  const request = WINSIZE_REQUEST[process.platform];
  if (!request) return void 0;
  const { stdout } = spawnSync2(
    "perl",
    ["-e", `my $b = "\\0" x 8; ioctl(STDIN, ${request}, $b); print join(",", unpack("S4", $b))`],
    { stdio: ["inherit", "pipe", "ignore"], encoding: "utf8" }
  );
  const [rows = 0, cols = 0, width = 0, height = 0] = (stdout ?? "").split(",").map(Number);
  return rows > 0 && cols > 0 && width > 0 && height > 0 ? { width: width / cols, height: height / rows } : void 0;
};
var probe = (directory) => new Promise((resolve) => {
  const reply = [];
  const finish = () => {
    clearTimeout(timer);
    process.stdin.off("data", collect);
    const text = reply.join("");
    const size = text.match(/\x1b\[6;(\d+);(\d+)t/);
    const cell2 = size ? { height: Number(size[1]), width: Number(size[2]) } : void 0;
    resolve({
      supported: text.includes(`\x1B_Gi=${PROBE_ID};OK`),
      cell: cell2 && cell2.width > 0 && cell2.height > 0 ? cell2 : cellFromKernel()
    });
  };
  const collect = (data) => {
    reply.push(data.toString());
    if (/\x1b\[\?[\d;]*c/.test(reply.join(""))) finish();
  };
  const timer = setTimeout(finish, PROBE_TIMEOUT_MS);
  process.stdin.on("data", collect);
  const path = join3(directory, "probe.rgb");
  writeFileSync(path, Buffer.alloc(3));
  write(`${graphics(`i=${PROBE_ID},s=1,v=1,a=q,t=f,f=24`, pathPayload(path))}\x1B[16t\x1B[c`);
});

// src/view.ts
var LIST = 36;
var MIN_COLS = 80;
var MIN_ROWS = 12;
var IMAGE_TOP = 3;
var MIN_IMAGE_WIDTH = 8;
var BYTES_PER_DRAW = 8 * 1024 * 1024;
var BYTES_KEPT = 40 * 1024 * 1024;
var BYTES_VISIBLE = BYTES_KEPT - BYTES_PER_DRAW;
var CONTINUE_MS = 60;
var FADE = 0.75;
var MARK_COLOR = [230, 0, 80, 255];
var LABELS = { base: "\u5909\u66F4\u524D", head: "\u5909\u66F4\u5F8C", diff: "\u5DEE\u5206\uFF08\u8D64\u304C\u5909\u308F\u3063\u305F\u6240\uFF09" };
var SIZE_OF = { base: "baselineSize", head: "currentSize", diff: "diffSize" };
var HELP = "q \u7D42\u4E86  \u2191\u2193 \u753B\u9762  [ ] \u6BD4\u8F03  jk \u7E26  n/p \u5DEE\u5206  1-3 \u8868\u793A  s \u30BD\u30FC\u30B9  o \u30EC\u30DD\u30FC\u30C8";
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error("\u30BF\u30FC\u30DF\u30CA\u30EB\u3067\u76F4\u63A5\u5B9F\u884C\u3057\u3066\u304F\u3060\u3055\u3044\uFF08Claude Code \u306E ! \u304B\u3089\u306F\u52D5\u304D\u307E\u305B\u3093\uFF09");
  process.exit(1);
}
var entries = listRuns();
if (entries.length === 0) {
  console.log(`\u4FDD\u5B58\u3057\u305F\u6BD4\u8F03\u304C\u3042\u308A\u307E\u305B\u3093\u3002/github-vrt:compare \u3092\u5B9F\u884C\u3059\u308B\u3068\u3001\u3053\u3053\u306B\u4E26\u3073\u307E\u3059
\u4FDD\u5B58\u5148: ${clean(runsDir())}`);
  process.exit(0);
}
var items = entries.flatMap(
  (entry) => "run" in entry && entry.run.screens.length > 0 ? entry.run.screens.map((screen) => ({ entry, screen })) : [{ entry }]
);
var firstItemOf = (entry) => items.findIndex((item) => item.entry === entry);
var temporary = mkdtempSync(join4(tmpdir(), "vrt-view-"));
var state = {
  index: firstItemOf(entries[initialIndex(entries)]),
  mode: "side",
  flip: "head",
  y: 0,
  cell: { width: 1, height: 1 },
  tiles: /* @__PURE__ */ new Map(),
  pictures: /* @__PURE__ */ new Map(),
  nextId: 101,
  timer: void 0,
  notice: "",
  entered: false,
  exiting: false,
  external: false
};
var current = () => items[state.index];
var enter = () => {
  state.entered = true;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  write("\x1B[?1049h\x1B[?25l\x1B[?1000h\x1B[?1006h");
};
var forget = (keys) => keys.map((key) => {
  const { id, path } = state.tiles.get(key);
  state.tiles.delete(key);
  rmSync(path, { force: true });
  return graphics(`a=d,d=I,i=${id},q=2`);
}).join("");
var leave = () => {
  if (!state.entered) return;
  state.entered = false;
  clearTimeout(state.timer);
  write(`${forget([...state.tiles.keys()])}${graphics("a=d,d=A,q=2")}\x1B[?1006l\x1B[?1000l\x1B[?25h\x1B[?1049l`);
  try {
    process.stdin.setRawMode(false);
  } catch {
    return;
  }
  process.stdin.pause();
};
process.on("exit", () => {
  state.exiting = true;
  rmSync(temporary, { recursive: true, force: true });
  leave();
});
var quit = () => {
  if (!state.exiting) process.exit(0);
};
process.on("SIGTERM", quit);
process.on("SIGHUP", quit);
process.on("SIGINT", () => {
  if (!state.external) quit();
});
process.stdin.on("end", quit);
process.stdin.on("error", quit);
process.stdout.on("error", quit);
process.on("uncaughtException", (error) => {
  leave();
  console.error(String(error.stack ?? error).split("\n").map(clean).join("\n"));
  process.exit(1);
});
var parse = (bytes) => {
  try {
    return import_pngjs.PNG.sync.read(bytes);
  } catch {
    throw new Error("\u753B\u50CF\u304C\u58CA\u308C\u3066\u3044\u307E\u3059");
  }
};
var readImage = (dir, side, { key }, width, height) => {
  const image = parse(readFileSync2(join4(dir, side, `${key}.png`)));
  if (image.width !== width || image.height !== height) throw new Error("\u753B\u50CF\u306E\u5927\u304D\u3055\u304C\u8A18\u9332\u3068\u9055\u3044\u307E\u3059");
  return image;
};
var overlay = (mask, head) => {
  const data = Buffer.alloc(mask.width * mask.height * 4, 255);
  data.forEach((_, index) => {
    const channel = index & 3;
    const pixel = index >> 2;
    if (mask.data[pixel * 4 + 3]) {
      data[index] = MARK_COLOR[channel];
      return;
    }
    const x = pixel % mask.width;
    const y = (pixel - x) / mask.width;
    if (channel === 3 || x >= head.width || y >= head.height) return;
    data[index] = Math.round(head.data[(y * head.width + x) * 4 + channel] * (1 - FADE) + 255 * FADE);
  });
  return data;
};
var decode = (side, dir, screen) => {
  const { width, height } = screen[SIZE_OF[side]];
  if (width < MIN_IMAGE_WIDTH) return { error: "\u753B\u50CF\u304C\u5C0F\u3055\u3059\u304E\u307E\u3059" };
  try {
    const image = readImage(dir, side, screen, width, height);
    if (side !== "diff") return { data: image.data, width };
    const size = screen.currentSize;
    if (!size) return { error: "\u5909\u66F4\u5F8C\u306E\u753B\u50CF\u304C\u3042\u308A\u307E\u305B\u3093" };
    return { data: overlay(image, readImage(dir, "head", screen, size.width, size.height)), width };
  } catch (error) {
    const missing = error.code === "ENOENT";
    return { error: missing ? "\u753B\u50CF\u30D5\u30A1\u30A4\u30EB\u304C\u3042\u308A\u307E\u305B\u3093" : error.message };
  }
};
var pictureOf = (side, screen) => {
  const cached = state.pictures.get(side);
  if (cached) return cached;
  const picture = decode(side, current().entry.dir, screen);
  state.pictures.set(side, picture);
  return picture;
};
var upload = (data, tile) => {
  const id = state.nextId++;
  const path = join4(temporary, `${id}.rgba`);
  const pixels = tilePixels(data, tile, id);
  writeFileSync2(path, pixels);
  state.tiles.set(tile.key, { id, path, bytes: pixels.length });
  return transmit(id, tile.width, tile.tilePx, path);
};
var evict = (visible, incoming) => {
  const kept = [...state.tiles.values()].reduce((sum, { bytes }) => sum + bytes, 0);
  return kept + incoming > BYTES_KEPT ? forget([...state.tiles.keys()].filter((key) => !visible.has(key))) : "";
};
var tooSmall = () => process.stdout.columns < MIN_COLS || process.stdout.rows < MIN_ROWS;
var sidesOf = (screen) => {
  const wanted = {
    side: ["base", "head"],
    diff: [screen.diffSize ? "diff" : "head"],
    flip: [state.flip]
  };
  const present = (side) => Boolean(screen[SIZE_OF[side]]);
  const sides = wanted[state.mode].filter(present);
  return sides.length > 0 ? sides : ["base", "head"].filter(present);
};
var shrinkOf = (sizes) => Math.max(1, Math.ceil(Math.sqrt(sizes.reduce((sum, size) => sum + size, 0) / BYTES_VISIBLE)));
var layout = () => {
  const { screen } = current();
  const sides = screen ? sidesOf(screen) : [];
  const rows = Math.max(1, process.stdout.rows - 4);
  const paneCols = Math.max(1, Math.floor((process.stdout.columns - LIST - 2 - 2 * (sides.length - 1)) / sides.length));
  const shapes = sides.map((side, index) => {
    const { width, height } = screen[SIZE_OF[side]];
    const cols = Math.max(1, Math.min(paneCols, Math.floor(width * 2 / state.cell.width)));
    const scale = cols * state.cell.width / width;
    return {
      side,
      width,
      height,
      cols,
      paneCols,
      rowPx: state.cell.height / scale,
      visible: Math.floor(rows * state.cell.height / scale),
      left: LIST + 3 + index * (paneCols + 2)
    };
  });
  const shrink = shrinkOf(shapes.map(({ width, rowPx }) => width * rowPx * (rows + 2 * TILE_ROWS) * 4));
  const panes = shapes.map((shape) => ({ ...shape, shrink }));
  return {
    panes,
    rows,
    maxY: Math.max(0, ...panes.map(({ height, visible }) => height - visible)),
    page: panes.length > 0 ? Math.min(...panes.map(({ visible }) => visible)) : 0
  };
};
var headingOf = ({ repository, branch, pullRequest, headSha, screens }) => {
  const changed = screens.filter(({ status }) => status !== "unchanged").length;
  const name = repository.slice(repository.indexOf("/") + 1);
  return `[${changed}/${screens.length}] ${name} ${pullRequest === void 0 ? branch || headSha.slice(0, 7) : `#${pullRequest}`}`;
};
var rowOf = ({ entry, screen }, selected) => {
  const highlight = selected ? "\x1B[7m" : "";
  if ("error" in entry) return `${highlight || "\x1B[2m"}${fit(`\u8AAD\u3081\u306A\u3044: ${entry.error}`, LIST)}\x1B[0m`;
  if (!screen) return `${highlight || "\x1B[2m"}${fit(" \u753B\u9762\u304C\u3042\u308A\u307E\u305B\u3093", LIST)}\x1B[0m`;
  const mark = { added: "\u8FFD\u52A0", removed: "\u524A\u9664", changed: `${(screen.diffRatio * 100).toFixed(2)}%`, unchanged: "\u4E00\u81F4" }[screen.status];
  const style = highlight || (screen.status === "unchanged" ? "\x1B[2m" : "\x1B[33m");
  return `${style} ${fit(screen.key, LIST - 9)}${mark.padStart(mark.endsWith("%") ? 7 : 5)} \x1B[0m`;
};
var listLines = () => items.flatMap((item, index) => {
  const row = { index, text: rowOf(item, index === state.index) };
  if (!("run" in item.entry) || items[index - 1]?.entry === item.entry) return [row];
  return [{ index: -1, text: `\x1B[1;36m${fit(headingOf(item.entry.run), LIST)}\x1B[0m` }, row];
});
var listText = () => {
  const lines = listLines();
  const selected = lines.findIndex(({ index }) => index === state.index);
  const rows = process.stdout.rows - 1;
  const from = Math.max(0, Math.min(lines.length - rows, selected - Math.floor(rows / 2)));
  return lines.slice(from, from + rows).map(({ text }, row) => at(row + 1, 1) + text).join("");
};
var infoOf = (maxY, page) => {
  const { entry, screen } = current();
  if ("error" in entry) return `\u8AAD\u3081\u306A\u3044: ${entry.error}\u3002\u4E0D\u8981\u306A\u3089\u6D88\u305B\u307E\u3059: ${entry.dir}`;
  const { branch, baseSha, headSha } = entry.run;
  const source = `${branch || "\uFF08\u30D6\u30E9\u30F3\u30C1\u306A\u3057\uFF09"}  ${baseSha.slice(0, 7)}..${headSha.slice(0, 7)}`;
  if (!screen) return `${state.notice}  ${source}`;
  const regions = screen.diffRegions;
  const passed = state.y >= maxY ? regions.length : regions.filter((y) => y <= state.y + page / 3 + 1).length;
  const position = regions.length ? `\uFF08${passed}/${regions.length}\uFF09` : "";
  const notice = state.notice ? `${state.notice}  ` : "";
  return `${notice}${screen.key}  ${source}  \u5DEE\u5206 ${regions.length} \u304B\u6240${position}  \u7E26 ${state.y}/${maxY}px`;
};
var clearedScreen = () => `${graphics("a=d,d=a,q=2")}\x1B[0m${Array.from({ length: process.stdout.rows }, (_, row) => `${at(row + 1, 1)}\x1B[K`).join("")}`;
var labelOf = (side, { status }) => state.mode === "diff" && side === "head" && status !== "added" ? `${LABELS.head}\uFF08\u5DEE\u5206\u306A\u3057\uFF09` : LABELS[side];
var draw = () => {
  clearTimeout(state.timer);
  if (tooSmall()) {
    write(`\x1B[?2026h${clearedScreen()}${at(1, 1)}${fit("\u30BF\u30FC\u30DF\u30CA\u30EB\u3092\u5E83\u3052\u3066\u304F\u3060\u3055\u3044", process.stdout.columns)}\x1B[?2026l`);
    return;
  }
  const { screen } = current();
  const { panes, rows, maxY, page } = layout();
  state.y = Math.max(0, Math.min(maxY, Math.round(state.y)));
  const views = panes.map((pane) => ({ pane, picture: pictureOf(pane.side, screen) }));
  const wanted = views.flatMap(
    ({ pane, picture }) => "error" in picture ? [] : tilesOf(pane, state.y, rows).map((tile) => ({ tile, data: picture.data, left: pane.left }))
  );
  const missing = wanted.filter(({ tile }) => !state.tiles.has(tile.key));
  const sizes = missing.map(({ tile }) => tile.width * tile.tilePx * 4);
  const batch = missing.filter(
    (_, index) => index === 0 || sizes.slice(0, index + 1).reduce((sum, size) => sum + size, 0) <= BYTES_PER_DRAW
  );
  const removed = evict(
    new Set(wanted.map(({ tile }) => tile.key)),
    sizes.slice(0, batch.length).reduce((sum, size) => sum + size, 0)
  );
  const uploads = removed + batch.map(({ data, tile }) => upload(data, tile)).join("");
  const images = wanted.flatMap(({ tile, left }) => {
    const sent = state.tiles.get(tile.key);
    return sent ? [place(sent.id, tile, IMAGE_TOP, left)] : [];
  }).join("");
  if (batch.length < missing.length) state.timer = setTimeout(draw, CONTINUE_MS);
  const titles = views.map(({ pane, picture }) => {
    const title = `${at(2, pane.left)}\x1B[1m${fit(labelOf(pane.side, screen), pane.paneCols)}\x1B[0m`;
    return "error" in picture ? title + at(IMAGE_TOP, pane.left) + fit(`\u8AAD\u3081\u306A\u3044: ${picture.error}`, pane.paneCols) : title;
  }).join("");
  write(
    `\x1B[?2026h${uploads}${clearedScreen()}${listText()}` + at(1, LIST + 3) + fit(infoOf(maxY, page), process.stdout.columns - LIST - 3) + titles + images + `${at(process.stdout.rows, 1)}\x1B[2m${fit(HELP, process.stdout.columns - 1)}\x1B[0m\x1B[?2026l`
  );
};
var jump = (direction, first = false) => {
  const offset = layout().page / 3;
  const targets = (current().screen?.diffRegions ?? []).map((y) => Math.max(0, y - offset));
  const ahead = () => direction > 0 ? targets.find((y) => y > state.y + 1) : targets.findLast((y) => y < state.y - 1);
  const target = first ? targets[0] : ahead();
  if (target !== void 0) {
    state.y = target;
    return;
  }
  if (!first) state.notice = "\u3053\u308C\u4EE5\u4E0A\u306E\u5DEE\u5206\u306F\u3042\u308A\u307E\u305B\u3093";
};
var reset = () => {
  state.pictures.clear();
  state.y = 0;
  state.flip = "head";
  jump(1, true);
};
var select = (index) => {
  const next = Math.max(0, Math.min(items.length - 1, index));
  if (next === state.index) return;
  state.index = next;
  write(forget([...state.tiles.keys()]));
  reset();
};
var selectWork = (direction) => {
  const entry = entries[entries.indexOf(current().entry) + direction];
  if (entry) select(firstItemOf(entry));
};
var sourceProblem = ({ gitDir, baseSha, headSha }) => {
  if (!existsSync(gitDir)) return `\u30EA\u30DD\u30B8\u30C8\u30EA\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093: ${gitDir}`;
  const checks = [baseSha, headSha].map((sha) => spawnSync3("git", [`--git-dir=${gitDir}`, "cat-file", "-e", `${sha}^{commit}`]));
  const failed = checks.find(({ error }) => error);
  if (failed) return `git \u3092\u5B9F\u884C\u3067\u304D\u307E\u305B\u3093: ${failed.error.message}`;
  return checks.some(({ status }) => status !== 0) ? "\u30B3\u30DF\u30C3\u30C8\u304C\u624B\u5143\u306B\u3042\u308A\u307E\u305B\u3093\u3002git fetch \u3092\u8A66\u3057\u3066\u304F\u3060\u3055\u3044" : void 0;
};
var showSource = () => {
  const { entry } = current();
  if (!("run" in entry)) return;
  const { gitDir, baseSha, headSha } = entry.run;
  const problem = sourceProblem(entry.run);
  if (problem) {
    state.notice = problem;
    return;
  }
  leave();
  state.external = true;
  const { status, stderr, error } = spawnSync3(
    "git",
    [
      "--paginate",
      `--git-dir=${gitDir}`,
      "-c",
      "color.ui=always",
      "diff",
      "--no-ext-diff",
      "--stat",
      "--patch",
      baseSha,
      headSha,
      "--"
    ],
    { stdio: ["inherit", "inherit", "pipe"], encoding: "utf8", env: { ...process.env, GIT_PAGER: "less -R -+F" } }
  );
  enter();
  setTimeout(() => state.external = false, 100);
  if (error) state.notice = `git \u3092\u5B9F\u884C\u3067\u304D\u307E\u305B\u3093: ${error.message}`;
  if (status) state.notice = `\u30BD\u30FC\u30B9\u306E\u5DEE\u5206\u3092\u51FA\u305B\u307E\u305B\u3093: ${stderr.trim().split("\n")[0] || `\u7D42\u4E86\u30B3\u30FC\u30C9 ${status}`}`;
};
var openReport = () => {
  const { entry } = current();
  if (!("run" in entry)) return;
  const report = join4(entry.dir, REPORT_FILE);
  if (!existsSync(report)) {
    state.notice = `${REPORT_FILE} \u304C\u3042\u308A\u307E\u305B\u3093`;
    return;
  }
  const command = process.platform === "darwin" ? "open" : "xdg-open";
  const fail = (reason) => {
    state.notice = `\u30EC\u30DD\u30FC\u30C8\u3092\u958B\u3051\u307E\u305B\u3093: ${reason}`;
    if (state.entered) draw();
  };
  const child = spawn(command, [report], { stdio: "ignore", detached: true });
  child.on("error", (error) => fail(error.message));
  child.on("exit", (code) => {
    if (code) fail(`${command} \u304C\u7D42\u4E86\u30B3\u30FC\u30C9 ${code} \u3067\u5931\u6557\u3057\u307E\u3057\u305F`);
  });
  child.unref();
};
var flip = () => {
  state.flip = state.mode === "flip" && state.flip === "head" ? "base" : "head";
  state.mode = "flip";
};
var scroll = (pages) => {
  state.y += layout().page * pages;
};
var actions = {
  "\x1B[A": () => select(state.index - 1),
  "\x1B[B": () => select(state.index + 1),
  "[": () => selectWork(-1),
  "]": () => selectWork(1),
  j: () => scroll(0.15),
  k: () => scroll(-0.15),
  d: () => scroll(0.8),
  u: () => scroll(-0.8),
  g: () => state.y = 0,
  G: () => state.y = layout().maxY,
  n: () => jump(1),
  p: () => jump(-1),
  1: () => state.mode = "side",
  2: () => state.mode = "diff",
  3: () => state.mode = "flip",
  " ": flip,
  s: showSource,
  o: openReport,
  q: quit,
  "": quit
};
var onInput = (data) => {
  const tokens = data.toString().match(/\x1b\[<\d+;\d+;\d+[Mm]|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b_[^\x1b]*\x1b\\|\x1bO.|\x1b.|[^\x1b]/g) ?? [];
  const handled = tokens.map((token) => {
    const wheel = token.match(/^\x1b\[<(64|65);/);
    const action = wheel ? () => scroll(wheel[1] === "65" ? 0.04 : -0.04) : actions[token];
    if (!action) return false;
    state.notice = "";
    action();
    if (!tooSmall()) state.y = Math.max(0, Math.min(layout().maxY, state.y));
    return true;
  });
  if (handled.includes(true)) draw();
};
var onResize = () => {
  state.cell = cellFromKernel() ?? state.cell;
  write(forget([...state.tiles.keys()]));
  draw();
};
enter();
var { supported, cell } = await probe(temporary);
if (!supported || !cell) {
  leave();
  const reason = `\u753B\u50CF: ${supported ? "\u5BFE\u5FDC" : "\u5FDC\u7B54\u306A\u3057"}\u3001\u6587\u5B57\u30B5\u30A4\u30BA: ${cell ? "\u53D6\u5F97" : "\u5FDC\u7B54\u306A\u3057"}`;
  const hint = process.env.HERDR_ENV ? "herdr 0.7 \u7CFB\u3067\u306F ~/.config/herdr/config.toml \u306E [experimental] \u306B kitty_graphics = true \u3092\u8DB3\u3057\u3001herdr server reload-config \u3092\u5B9F\u884C\u3057\u3066\u304B\u3089\u3001\u3064\u306A\u304E\u76F4\u3057\u3066\u65B0\u3057\u3044\u30DA\u30A4\u30F3\u3067\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002\u76F4\u3089\u306A\u3051\u308C\u3070\u3001herdr \u3092\u901A\u3055\u305A Ghostty \u3067\u958B\u3044\u3066\u304F\u3060\u3055\u3044" : "Kitty graphics protocol \u306B\u5BFE\u5FDC\u3057\u305F\u30BF\u30FC\u30DF\u30CA\u30EB\uFF08Ghostty \u306A\u3069\uFF09\u3067\u3001tmux \u306A\u3069\u3092\u901A\u3055\u305A\u306B\u958B\u3044\u3066\u304F\u3060\u3055\u3044";
  console.error(`\u3053\u306E\u30BF\u30FC\u30DF\u30CA\u30EB\u3067\u306F\u753B\u50CF\u3092\u8868\u793A\u3067\u304D\u307E\u305B\u3093\uFF08${reason}\uFF09\u3002${hint}`);
  process.exit(1);
}
state.cell = cell;
reset();
process.stdin.on("data", onInput);
process.stdout.on("resize", onResize);
draw();
