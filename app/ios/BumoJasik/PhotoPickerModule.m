#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(PhotoPickerModule, NSObject)

RCT_EXTERN_METHOD(pickPhoto:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(deleteLocalFile:(NSString *)uri
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
