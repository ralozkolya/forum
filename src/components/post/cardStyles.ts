import { StyleSheet } from 'react-native';

const RADIUS = 12;

// One post spans several list rows that together have to look like a single card.
export const cardStyles = StyleSheet.create({
  top: {
    marginHorizontal: 8,
    marginTop: 8,
    borderTopLeftRadius: RADIUS,
    borderTopRightRadius: RADIUS,
  },
  middle: { marginHorizontal: 8, paddingHorizontal: 12, paddingVertical: 4 },
  bottom: {
    marginHorizontal: 8,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 8,
    borderBottomLeftRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
  },
});
