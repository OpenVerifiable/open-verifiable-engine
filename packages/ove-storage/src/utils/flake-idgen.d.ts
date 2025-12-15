declare module 'flake-idgen' {
  interface FlakeIdOptions {
    epoch?: number;
    datacenter?: number;
    worker?: number;
  }

  class FlakeId {
    constructor(options?: FlakeIdOptions);
    next(): Buffer;
  }

  export = FlakeId;
}

