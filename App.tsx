import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  PanResponder,
  PermissionsAndroid,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type ListRenderItem,
} from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
} from 'react-native-image-picker';
import WebView from 'react-native-webview';

const API_BASE_URL = 'http://10.0.2.2:8000';

type LatLng = {latitude: number; longitude: number};

type MarkerItem = {
  id: string;
  latitude: number;
  longitude: number;
  category_id: number;
  category_name: string;
  confidence: number;
  image_url: string;
  note?: string | null;
  status: string;
  created_at: string;
};

type MarkersResponse = {
  success: boolean;
  count: number;
  markers: MarkerItem[];
};

type ReportResponse = {
  success: boolean;
  message: string;
  marker: MarkerItem;
};

type NearestMarker = {
  marker: MarkerItem;
  meters?: number;
};

type UploadPhase =
  | 'idle'
  | 'Konum alınıyor'
  | 'Fotoğraf yükleniyor'
  | 'Model analiz ediyor'
  | 'Marker ekleniyor';

const categoryMeta: Record<
  string,
  {
    label: string;
    color: string;
    soft: string;
    icon: string;
    iconAsset: ImageSourcePropType;
  }
> = {
  cam_geri_donusum: {
    label: 'Cam Kumbarası',
    color: '#159A7A',
    soft: '#DDF7EE',
    icon: 'file:///android_asset/marker-icons/cam_kumbara.png',
    iconAsset: require('./img/cam_kumbara.png'),
  },
  cop_konteyniri: {
    label: 'Çöp Konteyneri',
    color: '#E07B24',
    soft: '#FFF0DE',
    icon: 'file:///android_asset/marker-icons/cop_konteyniri.webp',
    iconAsset: require('./img/cop_konteyniri.webp'),
  },
  cop_kutusu: {
    label: 'Çöp Kutusu',
    color: '#3867D6',
    soft: '#E6EEFF',
    icon: 'file:///android_asset/marker-icons/cop-kovasi.png',
    iconAsset: require('./img/cop-kovasi.png'),
  },
};

const categoryKeys = ['cam_geri_donusum', 'cop_konteyniri', 'cop_kutusu'];
const defaultCenter = {latitude: 39, longitude: 35};

function imageUrl(path: string) {
  return path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
}

function prettyCategory(categoryName: string) {
  return categoryMeta[categoryName]?.label ?? categoryName.replace(/_/g, ' ');
}

function getMimeType(uri: string) {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'bmp') return 'image/bmp';
  return 'image/jpeg';
}

function getFileName(uri: string) {
  return uri.split('?')[0].split('/').pop() || `rapor-${Date.now()}.jpg`;
}

function formatDistance(meters?: number) {
  if (meters === undefined) return 'Konum bekleniyor';
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

function distanceMeters(from: LatLng, to: LatLng) {
  const earth = 6371000;
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const deltaLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const deltaLng = ((to.longitude - from.longitude) * Math.PI) / 180;
  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLng / 2) *
      Math.sin(deltaLng / 2);
  return earth * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function requestAndroidPermission(
  permission: (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS],
  message: string,
) {
  if (Platform.OS !== 'android') return true;
  const granted = await PermissionsAndroid.request(permission, {
    title: 'İzin gerekli',
    message,
    buttonPositive: 'Tamam',
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

async function getCurrentPosition() {
  const allowed = await requestAndroidPermission(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    'Haritada kendi konumunu göstermek ve mesafe hesaplamak için konum izni gerekli.',
  );
  if (!allowed) throw new Error('Konum izni verilmedi.');

  return new Promise<LatLng>((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      error => reject(new Error(error.message || 'Konum alınamadı.')),
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 10000},
    );
  });
}

function createMapHtml(
  markers: Array<{
    id: string;
    latitude: number;
    longitude: number;
    category_name: string;
    confidence: number;
    note?: string | null;
    distance: string;
  }>,
  currentLocation: LatLng | null,
  selectedId?: string | null,
) {
  const selectedMarker = markers.find(marker => marker.id === selectedId);
  const center =
    currentLocation ?? selectedMarker ?? markers[0] ?? defaultCenter;
  const payload = markers.map(marker => {
    const meta = categoryMeta[marker.category_name] ?? categoryMeta.cop_kutusu;
    return {
      id: marker.id,
      latitude: marker.latitude,
      longitude: marker.longitude,
      label: meta.label,
      icon: meta.icon,
      note: marker.note?.trim() || '',
      confidence: Math.round(marker.confidence * 100),
      distance: marker.distance,
      selected: marker.id === selectedId,
    };
  });

  return `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #e7eee9; }
    .leaflet-control-attribution { display: none; }
    .leaflet-popup-content-wrapper { border-radius: 16px; box-shadow: 0 12px 24px rgba(23, 33, 29, .18); }
    .leaflet-popup-content { margin: 12px 14px; }
    .trash-marker {
      width: 30px;
      height: 30px;
      object-fit: contain;
      filter: drop-shadow(0 8px 7px rgba(23, 33, 29, .30));
      transform: translateY(-4px);
    }
    .trash-marker.selected {
      width: 38px;
      height: 38px;
      filter: drop-shadow(0 10px 10px rgba(21, 154, 122, .42));
    }
    .me {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #2E7DFF;
      border: 4px solid white;
      box-shadow: 0 0 0 10px rgba(46, 125, 255, .18), 0 8px 18px rgba(46, 125, 255, .32);
    }
    .popup {
      font-family: Arial, sans-serif;
      min-width: 150px;
      color: #17211D;
    }
    .popup-title { font-size: 14px; font-weight: 800; margin-bottom: 5px; }
    .popup-note { color: #46564F; font-size: 13px; line-height: 1.35; }
    .popup-distance { color: #159A7A; font-size: 12px; font-weight: 800; margin-top: 7px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const markers = ${JSON.stringify(payload)};
    const currentLocation = ${JSON.stringify(currentLocation)};
    const center = ${JSON.stringify(center)};
    const map = L.map('map', { zoomControl: false, closePopupOnClick: false }).setView([center.latitude, center.longitude], currentLocation ? 16 : 7);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

    if (currentLocation) {
      const meIcon = L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [26, 26], iconAnchor: [13, 13] });
      L.marker([currentLocation.latitude, currentLocation.longitude], { icon: meIcon, zIndexOffset: 1000 })
        .addTo(map)
        .bindPopup('<div class="popup"><div class="popup-title">Konumun</div><div class="popup-note">Mesafeler buradan hesaplanıyor.</div></div>', { autoPan: false });
    }

    let selectedLeafletMarker = null;
    markers.forEach(item => {
      const icon = L.divIcon({
        className: '',
        html: '<img class="trash-marker ' + (item.selected ? 'selected' : '') + '" src="' + item.icon + '">',
        iconSize: item.selected ? [38, 38] : [30, 30],
        iconAnchor: item.selected ? [19, 34] : [15, 27]
      });
      const detail = item.note || ('Güven oranı: %' + item.confidence);
      const popup =
        '<div class="popup">' +
          '<div class="popup-title">' + item.label + '</div>' +
          '<div class="popup-note">' + detail + '</div>' +
          '<div class="popup-distance">' + item.distance + '</div>' +
        '</div>';
      const marker = L.marker([item.latitude, item.longitude], { icon })
        .addTo(map)
        .on('click', () => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(item.id))
        .bindPopup(popup, { autoPan: false });
      if (item.selected) selectedLeafletMarker = marker;
    });
    if (selectedLeafletMarker) {
      selectedLeafletMarker.openPopup();
    }
  </script>
</body>
</html>`;
}

function App(): React.JSX.Element {
  const [markers, setMarkers] = useState<MarkerItem[]>([]);
  const [currentLocation, setCurrentLocation] = useState<LatLng | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<MarkerItem | null>(null);
  const [selectedImage, setSelectedImage] = useState<Asset | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [sheetOpen, setSheetOpen] = useState(true);
  const [activeCategories, setActiveCategories] =
    useState<string[]>(categoryKeys);

  const visibleMarkers = useMemo(
    () =>
      markers.filter(marker => activeCategories.includes(marker.category_name)),
    [activeCategories, markers],
  );

  const nearestMarkers = useMemo<NearestMarker[]>(() => {
    return visibleMarkers
      .map(marker => ({
        marker,
        meters: currentLocation
          ? distanceMeters(currentLocation, {
              latitude: marker.latitude,
              longitude: marker.longitude,
            })
          : undefined,
      }))
      .sort(
        (a, b) =>
          (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE),
      );
  }, [visibleMarkers, currentLocation]);

  const mapMarkers = useMemo(
    () =>
      nearestMarkers.map(({marker, meters}) => ({
        id: marker.id,
        latitude: marker.latitude,
        longitude: marker.longitude,
        category_name: marker.category_name,
        confidence: marker.confidence,
        note: marker.note,
        distance: formatDistance(meters),
      })),
    [nearestMarkers],
  );

  const activeMarker =
    selectedMarker && activeCategories.includes(selectedMarker.category_name)
      ? selectedMarker
      : nearestMarkers[0]?.marker ?? visibleMarkers[0];
  const activeDistance =
    activeMarker && currentLocation
      ? distanceMeters(currentLocation, {
          latitude: activeMarker.latitude,
          longitude: activeMarker.longitude,
        })
      : undefined;
  const activeMeta = activeMarker
    ? categoryMeta[activeMarker.category_name]
    : undefined;
  const mapHtml = useMemo(
    () => createMapHtml(mapMarkers, currentLocation, activeMarker?.id),
    [activeMarker?.id, currentLocation, mapMarkers],
  );

  useEffect(() => {
    if (!submitting) return;
    const timer = setInterval(
      () =>
        setProgress(current => (current < 0.86 ? current + 0.035 : current)),
      360,
    );
    return () => clearInterval(timer);
  }, [submitting]);

  const loadMarkers = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/markers?status=approved`);
    if (!response.ok) throw new Error('Marker listesi alınamadı.');
    const data = (await response.json()) as MarkersResponse;
    setMarkers(
      data.markers.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ),
    );
  }, []);

  const refreshLocation = useCallback(async () => {
    const position = await getCurrentPosition();
    setCurrentLocation(position);
    return position;
  }, []);

  const boot = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadMarkers(), refreshLocation()]);
    } catch (error) {
      Alert.alert(
        'Bilgi',
        error instanceof Error ? error.message : 'Veriler hazırlanamadı.',
      );
    } finally {
      setLoading(false);
    }
  }, [loadMarkers, refreshLocation]);

  useEffect(() => {
    boot();
  }, [boot]);

  const takePhoto = async () => {
    const allowed = await requestAndroidPermission(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      'Fotoğraf çekmek için kamera izni gerekli.',
    );
    if (!allowed) return;
    const result = await launchCamera({mediaType: 'photo', quality: 0.9});
    if (result.assets?.[0]) {
      setSelectedImage(result.assets[0]);
    }
  };

  const pickImage = async () => {
    const result = await launchImageLibrary({mediaType: 'photo', quality: 0.9});
    if (result.assets?.[0]) {
      setSelectedImage(result.assets[0]);
    }
  };

  const submitReport = async () => {
    if (!selectedImage?.uri) {
      Alert.alert('Fotoğraf seç', 'Önce bir fotoğraf çek veya galeriden seç.');
      return;
    }

    setSubmitting(true);
    setProgress(0.12);
    setPhase('Konum alınıyor');
    try {
      const position = await refreshLocation();
      setProgress(0.36);
      setPhase('Fotoğraf yükleniyor');

      const formData = new FormData();
      formData.append('file', {
        uri: selectedImage.uri,
        name: selectedImage.fileName || getFileName(selectedImage.uri),
        type: selectedImage.type || getMimeType(selectedImage.uri),
      } as unknown as Blob);
      formData.append('latitude', String(position.latitude));
      formData.append('longitude', String(position.longitude));
      if (note.trim()) formData.append('note', note.trim());

      setPhase('Model analiz ediyor');
      const response = await fetch(`${API_BASE_URL}/reports`, {
        method: 'POST',
        body: formData,
      });
      const data = (await response.json()) as
        | ReportResponse
        | {detail?: string};
      if (!response.ok || !('marker' in data)) {
        throw new Error(
          'detail' in data && data.detail
            ? data.detail
            : 'Rapor gönderilemedi.',
        );
      }

      setPhase('Marker ekleniyor');
      setProgress(1);
      setMarkers(current => [data.marker, ...current]);
      setSelectedMarker(data.marker);
      setSelectedImage(null);
      setNote('');
    } catch (error) {
      Alert.alert(
        'Rapor',
        error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.',
      );
    } finally {
      setTimeout(() => {
        setSubmitting(false);
        setProgress(0);
        setPhase('idle');
      }, 550);
    }
  };

  const selectMarkerFromMap = (markerId: string) => {
    const marker = markers.find(item => item.id === markerId);
    if (marker) setSelectedMarker(marker);
  };

  const toggleCategory = (categoryName: string) => {
    setActiveCategories(current => {
      if (current.includes(categoryName)) {
        return current.length === 1
          ? current
          : current.filter(item => item !== categoryName);
      }
      return [...current, categoryName];
    });
  };

  const renderNearestMarker = useCallback<ListRenderItem<NearestMarker>>(
    ({item}) => {
      const {marker, meters} = item;
      const meta =
        categoryMeta[marker.category_name] ?? categoryMeta.cop_kutusu;
      const selected = activeMarker?.id === marker.id;

      return (
        <Pressable
          onPress={() => setSelectedMarker(marker)}
          style={[styles.nearestChip, selected && styles.nearestChipActive]}>
          <Image
            source={{uri: imageUrl(marker.image_url)}}
            style={styles.nearestIcon}
            resizeMethod="resize"
            fadeDuration={120}
          />
          <Text style={styles.nearestTitle}>{meta.label}</Text>
          <Text style={styles.nearestDistance}>{formatDistance(meters)}</Text>
        </Pressable>
      );
    },
    [activeMarker?.id],
  );

  const sheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dy) > 12 &&
          Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 34) {
            setSheetOpen(false);
          }
          if (gestureState.dy < -34) {
            setSheetOpen(true);
          }
        },
      }),
    [],
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="transparent"
        translucent
      />
      <View style={styles.root}>
        <WebView
          originWhitelist={['*']}
          source={{html: mapHtml}}
          style={styles.map}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess
          allowUniversalAccessFromFileURLs
          mixedContentMode="always"
          onMessage={event => selectMarkerFromMap(event.nativeEvent.data)}
        />

        <View style={styles.topBar}>
          <View>
            <Text style={styles.brand}>ÇER-ÇÖP</Text>
            <Text style={styles.subtitle}>
              {currentLocation
                ? `${visibleMarkers.length}/${markers.length} nokta · konum aktif`
                : 'Konum bekleniyor'}
            </Text>
          </View>
          <Pressable onPress={boot} style={styles.topButton}>
            <Text style={styles.topButtonText}>Konumum</Text>
          </Pressable>
        </View>

        <View style={styles.floatingActions}>
          <Pressable onPress={takePhoto} style={styles.circleButton}>
            <Text style={styles.circleIcon}>📷</Text>
          </Pressable>
          <Pressable onPress={pickImage} style={styles.circleButton}>
            <Text style={styles.circleIcon}>🖼</Text>
          </Pressable>
        </View>

        <View style={styles.categoryRail}>
          {categoryKeys.map(categoryName => {
            const meta = categoryMeta[categoryName];
            const active = activeCategories.includes(categoryName);
            return (
              <Pressable
                key={categoryName}
                onPress={() => toggleCategory(categoryName)}
                style={[
                  styles.categoryButton,
                  active && {
                    backgroundColor: meta.soft,
                    borderColor: meta.color,
                  },
                ]}>
                <Image
                  source={meta.iconAsset}
                  style={[
                    styles.categoryIcon,
                    !active && styles.categoryIconMuted,
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.loadingPill}>
            <ActivityIndicator color="#159A7A" />
            <Text style={styles.loadingText}>Harita hazırlanıyor</Text>
          </View>
        ) : null}

        <View
          style={[styles.bottomSheet, !sheetOpen && styles.bottomSheetClosed]}>
          <View style={styles.sheetToggle} {...sheetPanResponder.panHandlers}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetToggleText}>
              {sheetOpen ? 'Aşağı kaydırarak kapat' : 'Yukarı kaydırarak aç'}
            </Text>
          </View>

          {!sheetOpen ? null : selectedImage?.uri ? (
            <View style={styles.reportPanel}>
              <Image
                source={{uri: selectedImage.uri}}
                style={styles.previewImage}
              />
              <View style={styles.reportBody}>
                <Text style={styles.sheetTitle}>Rapor hazırlanıyor</Text>
                <TextInput
                  multiline
                  onChangeText={setNote}
                  placeholder="Not ekle, örn. dolu konteyner"
                  placeholderTextColor="#7A8A83"
                  style={styles.input}
                  value={note}
                />
                {submitting ? (
                  <View style={styles.progressBox}>
                    <View style={styles.progressTop}>
                      <Text style={styles.progressPhase}>{phase}</Text>
                      <Text style={styles.progressPercent}>
                        %{Math.round(progress * 100)}
                      </Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {width: `${Math.round(progress * 100)}%`},
                        ]}
                      />
                    </View>
                  </View>
                ) : null}
                <Pressable
                  disabled={submitting}
                  onPress={submitReport}
                  style={styles.submitButton}>
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitText}>Analiz Et ve Ekle</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={styles.sheetTitle}>Yakındaki Noktalar</Text>
                  <Text style={styles.sheetSub}>
                    Filtrelenen markerlar mesafeye göre sıralanır.
                  </Text>
                </View>
                <Text style={styles.countBadge}>{visibleMarkers.length}</Text>
              </View>

              {activeMarker ? (
                <View style={styles.activeCard}>
                  <View
                    style={[
                      styles.activeIconBox,
                      {backgroundColor: activeMeta?.soft ?? '#EDF3EE'},
                    ]}>
                    <Image
                      source={activeMeta?.iconAsset}
                      style={styles.activeIcon}
                    />
                  </View>
                  <View style={styles.activeContent}>
                    <Text style={styles.activeTitle}>
                      {prettyCategory(activeMarker.category_name)}
                    </Text>
                    <Text style={styles.activeNote}>
                      {activeMarker.note?.trim() ||
                        `Güven oranı: %${Math.round(
                          activeMarker.confidence * 100,
                        )}`}
                    </Text>
                    <Text style={styles.activeDistance}>
                      {formatDistance(activeDistance)} uzaklıkta
                    </Text>
                  </View>
                </View>
              ) : null}

              <FlatList
                horizontal
                data={nearestMarkers}
                keyExtractor={item => item.marker.id}
                renderItem={renderNearestMarker}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.nearestList}
                initialNumToRender={4}
                maxToRenderPerBatch={3}
                windowSize={3}
                removeClippedSubviews
              />

              <Text style={styles.teamText}>
                İbrahim Bağışlar · Ulaş Şendur · Kamil Kaan KIDI
              </Text>
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: '#E7EEE9'},
  root: {flex: 1},
  map: {...StyleSheet.absoluteFillObject},
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: Platform.OS === 'android' ? 34 : 14,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,.94)',
    borderRadius: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    shadowColor: '#17211D',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 7,
  },
  brand: {color: '#17211D', fontSize: 26, fontWeight: '900'},
  subtitle: {color: '#62746B', fontSize: 12, fontWeight: '700', marginTop: 2},
  topButton: {
    backgroundColor: '#17211D',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  topButtonText: {color: '#FFFFFF', fontSize: 12, fontWeight: '900'},
  floatingActions: {position: 'absolute', right: 16, top: 130, gap: 12},
  circleButton: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    height: 52,
    justifyContent: 'center',
    shadowColor: '#17211D',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.14,
    shadowRadius: 14,
    width: 52,
    elevation: 7,
  },
  circleIcon: {fontSize: 23},
  categoryRail: {position: 'absolute', left: 16, top: 130, gap: 12},
  categoryButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,.94)',
    borderColor: 'rgba(255,255,255,.94)',
    borderRadius: 22,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
    shadowColor: '#17211D',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.12,
    shadowRadius: 14,
    width: 46,
    elevation: 6,
  },
  categoryIcon: {height: 30, resizeMode: 'contain', width: 30},
  categoryIconMuted: {opacity: 0.35},
  loadingPill: {
    position: 'absolute',
    top: 200,
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,.95)',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  loadingText: {color: '#17211D', fontSize: 13, fontWeight: '800'},
  bottomSheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(255,255,255,.96)',
    borderRadius: 28,
    maxHeight: '48%',
    padding: 14,
    shadowColor: '#17211D',
    shadowOffset: {width: 0, height: -8},
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 9,
  },
  bottomSheetClosed: {paddingBottom: 6, paddingTop: 10},
  sheetToggle: {alignItems: 'center'},
  sheetHandle: {
    alignSelf: 'center',
    backgroundColor: '#D6E0DA',
    borderRadius: 999,
    height: 5,
    width: 44,
  },
  sheetToggleText: {
    color: '#6F7D76',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 7,
    marginBottom: 12,
  },
  sheetHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitle: {color: '#17211D', fontSize: 20, fontWeight: '900'},
  sheetSub: {color: '#6F7D76', fontSize: 12, fontWeight: '700', marginTop: 3},
  countBadge: {
    backgroundColor: '#DDF7EE',
    borderRadius: 16,
    color: '#159A7A',
    fontSize: 14,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  activeCard: {
    backgroundColor: '#F7FAF7',
    borderRadius: 22,
    flexDirection: 'row',
    gap: 12,
    marginTop: 13,
    padding: 12,
  },
  activeIconBox: {
    alignItems: 'center',
    borderRadius: 18,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  activeIcon: {height: 42, resizeMode: 'contain', width: 42},
  activeContent: {flex: 1},
  activeTitle: {color: '#17211D', fontSize: 17, fontWeight: '900'},
  activeNote: {
    color: '#52635C',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    marginTop: 3,
  },
  activeDistance: {
    color: '#159A7A',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 6,
  },
  nearestList: {gap: 10, paddingTop: 12},
  nearestChip: {
    backgroundColor: '#F7FAF7',
    borderRadius: 18,
    width: 130,
    overflow: 'hidden',
    padding: 10,
  },
  nearestChipActive: {
    backgroundColor: '#E8F7F1',
    borderColor: '#159A7A',
    borderWidth: 1,
  },
  nearestIcon: {
    backgroundColor: '#DDE8DF',
    borderRadius: 13,
    height: 58,
    resizeMode: 'cover',
    width: 110,
  },
  nearestTitle: {
    color: '#17211D',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 7,
  },
  nearestDistance: {
    color: '#6F7D76',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  teamText: {
    color: '#7A8A83',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 12,
    textAlign: 'center',
  },
  reportPanel: {flexDirection: 'row', gap: 12},
  previewImage: {
    backgroundColor: '#DDE8DF',
    borderRadius: 22,
    height: 126,
    width: 104,
  },
  reportBody: {flex: 1, gap: 10},
  input: {
    backgroundColor: '#F7FAF7',
    borderColor: '#E1E9E3',
    borderRadius: 18,
    borderWidth: 1,
    color: '#17211D',
    fontSize: 14,
    minHeight: 62,
    paddingHorizontal: 12,
    paddingVertical: 9,
    textAlignVertical: 'top',
  },
  progressBox: {gap: 7},
  progressTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressPhase: {color: '#17211D', fontSize: 12, fontWeight: '900'},
  progressPercent: {color: '#159A7A', fontSize: 12, fontWeight: '900'},
  progressTrack: {
    backgroundColor: '#DFE9E3',
    borderRadius: 999,
    height: 9,
    overflow: 'hidden',
  },
  progressFill: {backgroundColor: '#159A7A', borderRadius: 999, height: '100%'},
  submitButton: {
    alignItems: 'center',
    backgroundColor: '#159A7A',
    borderRadius: 18,
    justifyContent: 'center',
    minHeight: 46,
  },
  submitText: {color: '#FFFFFF', fontSize: 14, fontWeight: '900'},
});

export default App;
